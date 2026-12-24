import { createContext, use, type Dispatch } from 'react';
import { tidyRoom, type Room } from '../rooms/model';
import type { Aim, Hours, Rules } from '../placement/optimize';
import type { ExampleRoom } from '../rooms/examples';
import type { Units } from '../rooms/units';
import type { Detail } from '../simulation/exposure';
import type { IsoDate } from '../solar/time';
import { newId } from '../rooms/model';

export type Selection = { type: 'window' | 'furniture' | 'zone'; id: string } | null;

export interface RoomState {
  room: Room;
  past: Room[];
  future: Room[];
  selection: Selection;
}

export type RoomAction =
  | { type: 'open'; room: Room }
  /** Changes the room. Without `keep`, the previous room can be returned to with undo. */
  | { type: 'edit'; change: (room: Room) => Room; keep?: boolean }
  /** Remembers the room as it is now, before a drag that sends many small edits. */
  | { type: 'checkpoint' }
  | { type: 'undo' }
  | { type: 'redo' }
  | { type: 'select'; selection: Selection };

const HISTORY = 60;

export const isExample = (room: Pick<Room, 'id'>) => room.id.startsWith('example-');

function exists(room: Room, selection: Selection): Selection {
  if (!selection) return null;
  const list = { window: room.windows, furniture: room.furniture, zone: room.zones }[
    selection.type
  ];
  return list.some((item) => item.id === selection.id) ? selection : null;
}

export function roomReducer(state: RoomState, action: RoomAction): RoomState {
  const { room, past, future } = state;
  switch (action.type) {
    case 'open':
      return { room: action.room, past: [], future: [], selection: null };
    case 'checkpoint':
      return { ...state, past: [...past, room].slice(-HISTORY), future: [] };
    case 'edit': {
      const changed = tidyRoom(action.change(room));
      // Editing an example turns it into a room of your own, and leaves the example as it was.
      const next = isExample(room) ? { ...changed, id: newId() } : changed;
      return {
        room: next,
        past: action.keep ? past : [...past, room].slice(-HISTORY),
        future: action.keep ? future : [],
        selection: exists(next, state.selection),
      };
    }
    case 'undo': {
      const previous = past.at(-1);
      if (!previous) return state;
      const next = { ...previous, id: room.id };
      return {
        room: next,
        past: past.slice(0, -1),
        future: [room, ...future],
        selection: exists(next, state.selection),
      };
    }
    case 'redo': {
      const [following, ...rest] = future;
      if (!following) return state;
      const next = { ...following, id: room.id };
      return {
        room: next,
        past: [...past, room],
        future: rest,
        selection: exists(next, state.selection),
      };
    }
    case 'select':
      return { ...state, selection: action.selection };
  }
}

/** What the person is looking at, as opposed to what the room is. */
export interface View {
  date: IsoDate;
  /** Real minutes since local midnight. */
  elapsed: number;
  /** Height of the plane on which sunlight is calculated. */
  height: number;
  detail: Detail;
  /** The light at one moment, or the total over the day. */
  layer: 'moment' | 'day';
  space: 'plan' | '3d';
}

export interface PlacementSetup {
  /** Null until a piece is chosen. See `pieceFor`. */
  itemId: string | null;
  aim: Aim;
  hours: Hours[];
  rules: Rules;
  /** Average over one date in each season instead of the chosen date. */
  yearRound: boolean;
  height: number;
}

export function setupFor(example?: ExampleRoom): PlacementSetup {
  const rules = { againstWall: true, keepWindowsClear: true, mayTurn: true, gap: 0 };
  const base: PlacementSetup = {
    itemId: null,
    aim: 'avoid',
    hours: [{ from: 540, to: 1020 }],
    rules,
    yearRound: false,
    height: 0.75,
  };
  if (!example) return base;
  const { item, ...rest } = example.suggestion;
  const kind = example.room.furniture.find((f) => f.id === item)?.kind;
  return { ...base, ...rest, itemId: item, height: kind === 'desk' ? 0.75 : 1.1 };
}

export interface Studio extends RoomState {
  dispatch: Dispatch<RoomAction>;
  edit: (change: (room: Room) => Room, keep?: boolean) => void;
  units: Units;
  setUnits: (units: Units) => void;
  view: View;
  setView: (change: Partial<View>) => void;
  setup: PlacementSetup;
  setSetup: (change: Partial<PlacementSetup>) => void;
  /** Saved rooms, most recently changed first. */
  library: Room[];
  openRoom: (room: Room) => void;
}

export const StudioContext = createContext<Studio | null>(null);

export function useStudio(): Studio {
  const studio = use(StudioContext);
  if (!studio) throw new Error('useStudio needs a StudioContext above it.');
  return studio;
}
