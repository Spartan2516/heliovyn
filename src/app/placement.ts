import type { Furniture, Room } from '../rooms/model';
import type { Aim, Hours, Request } from '../placement/optimize';
import { DETAIL } from '../simulation/exposure';
import { seasonsOf } from '../solar/day';
import type { PlacementSetup, View } from './state';

export type GoalId = 'avoid' | 'seek' | 'balance' | 'morning' | 'afternoon';

export const GOALS: Record<GoalId, { label: string; aim: Aim; hours?: Hours }> = {
  avoid: { label: 'Keep direct sun off', aim: 'avoid' },
  seek: { label: 'Get the most sun', aim: 'seek' },
  balance: { label: 'Balance sun and shade', aim: 'balance' },
  morning: { label: 'Sunny morning reading spot', aim: 'seek', hours: { from: 420, to: 660 } },
  afternoon: { label: 'Afternoon sunlight', aim: 'seek', hours: { from: 780, to: 1080 } },
};

export function goalOf({ aim, hours }: PlacementSetup): GoalId {
  const [only] = hours;
  const preset = (['morning', 'afternoon'] as const).find((id) => {
    const wanted = GOALS[id].hours;
    return (
      aim === 'seek' && hours.length === 1 && only?.from === wanted?.from && only?.to === wanted?.to
    );
  });
  return preset ?? aim;
}

/** The piece to place: the chosen one, or else a desk or whatever comes first. */
export function pieceFor(room: Room, setup: PlacementSetup): Furniture | undefined {
  return (
    room.furniture.find((f) => f.id === setup.itemId) ??
    room.furniture.find((f) => f.kind === 'desk') ??
    room.furniture[0]
  );
}

/** Hours must run forward and have some length. */
export const validHours = (hours: Hours[]) => hours.length > 0 && hours.every((h) => h.to > h.from);

/** Null when there is nothing to place or the hours are not usable yet. */
export function placementRequest(
  room: Room,
  item: Furniture | undefined,
  setup: PlacementSetup,
  view: Pick<View, 'date' | 'detail'>,
): Request | null {
  if (!item || !validHours(setup.hours)) return null;
  const { cell, step } = DETAIL[view.detail];
  const year = Number(view.date.slice(0, 4));
  return {
    room: { ...room, furniture: room.furniture.map((f) => (f.id === item.id ? item : f)) },
    item,
    goal: { aim: setup.aim, hours: setup.hours, height: Math.min(setup.height, room.height) },
    rules: setup.rules,
    dates: setup.yearRound
      ? seasonsOf(year, room.place.latitude).map((season) => season.date)
      : [view.date],
    settings: { cell, step },
  };
}
