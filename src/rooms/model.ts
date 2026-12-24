import type { Place } from '../solar/day';
import { city } from '../solar/cities';

/** Walls are named by where they sit on the plan, not by compass direction. */
export type WallId = 'top' | 'right' | 'bottom' | 'left';
export const WALLS: readonly WallId[] = ['top', 'right', 'bottom', 'left'];

export type Rotation = 0 | 90 | 180 | 270;

export const FURNITURE_KINDS = [
  'desk',
  'bed',
  'sofa',
  'armchair',
  'table',
  'shelf',
  'wardrobe',
  'plant',
  'other',
] as const;
export type FurnitureKind = (typeof FURNITURE_KINDS)[number];

/** All lengths are in metres. */
export interface RoomWindow {
  id: string;
  wall: WallId;
  /** Distance from the left end (top and bottom walls) or the top end (side walls). */
  offset: number;
  width: number;
  height: number;
  /** Height of the bottom of the opening above the floor. */
  sill: number;
  /** The sun is hidden from this window while it is lower than this, in degrees. */
  skyline: number;
}

export interface Rect {
  x: number;
  y: number;
  width: number;
  depth: number;
}

export interface Furniture {
  id: string;
  kind: FurnitureKind;
  name: string;
  /** Left and top edges of the space it takes up on the plan, after turning. */
  x: number;
  y: number;
  /** Size before turning. At rotation 0 the back is towards the top wall. */
  width: number;
  depth: number;
  height: number;
  rotation: Rotation;
}

export interface Zone extends Rect {
  id: string;
  name: string;
}

export interface Room {
  id: string;
  name: string;
  /** Left to right on the plan. */
  width: number;
  /** Top to bottom on the plan. */
  depth: number;
  height: number;
  wallThickness: number;
  /** Compass direction you face when looking out through the top wall, in degrees from true north. */
  bearing: number;
  place: Place;
  windows: RoomWindow[];
  furniture: Furniture[];
  zones: Zone[];
  /** The spot whose sunlight is reported in detail. */
  spot: { x: number; y: number };
  updatedAt: number;
}

export const LIMITS = {
  roomSide: [1.5, 20],
  roomHeight: [1.8, 6],
  wallThickness: [0, 0.6],
  windowWidth: [0.2, 20],
  windowHeight: [0.2, 6],
  furnitureSide: [0.1, 5],
  furnitureHeight: [0, 3],
  zoneSide: [0.1, 20],
  skyline: [0, 80],
  windows: 20,
  furniture: 40,
  zones: 20,
  name: 60,
} as const;

export const newId = (): string => crypto.randomUUID();

export const clamp = (value: number, low: number, high: number): number =>
  Math.max(low, Math.min(Math.max(low, high), value));

export function wallLength(room: Pick<Room, 'width' | 'depth'>, wall: WallId): number {
  return wall === 'top' || wall === 'bottom' ? room.width : room.depth;
}

/** The space a piece of furniture takes up on the plan. */
export function footprint(item: Omit<Furniture, 'id' | 'kind' | 'name' | 'height'>): Rect {
  const turned = item.rotation === 90 || item.rotation === 270;
  return {
    x: item.x,
    y: item.y,
    width: turned ? item.depth : item.width,
    depth: turned ? item.width : item.depth,
  };
}

export function overlaps(a: Rect, b: Rect, gap = 0): boolean {
  const slack = 1e-6;
  return (
    a.x < b.x + b.width + gap - slack &&
    b.x < a.x + a.width + gap - slack &&
    a.y < b.y + b.depth + gap - slack &&
    b.y < a.y + a.depth + gap - slack
  );
}

export function isInside(rect: Rect, room: Pick<Room, 'width' | 'depth'>): boolean {
  const slack = 1e-6;
  return (
    rect.x >= -slack &&
    rect.y >= -slack &&
    rect.x + rect.width <= room.width + slack &&
    rect.y + rect.depth <= room.depth + slack
  );
}

export interface FurnitureType {
  label: string;
  width: number;
  depth: number;
  height: number;
  /** A sensible height at which sunlight matters for this piece. */
  checkHeight: number;
}

export const FURNITURE_TYPES: Record<FurnitureKind, FurnitureType> = {
  desk: { label: 'Desk', width: 1.4, depth: 0.7, height: 0.75, checkHeight: 0.75 },
  bed: { label: 'Bed', width: 1.4, depth: 2, height: 0.5, checkHeight: 0.6 },
  sofa: { label: 'Sofa', width: 2.1, depth: 0.9, height: 0.8, checkHeight: 1.1 },
  armchair: { label: 'Armchair', width: 0.8, depth: 0.85, height: 0.9, checkHeight: 1.1 },
  table: { label: 'Table', width: 1.6, depth: 0.9, height: 0.75, checkHeight: 0.75 },
  shelf: { label: 'Bookshelf', width: 1, depth: 0.3, height: 1.8, checkHeight: 1 },
  wardrobe: { label: 'Wardrobe', width: 1.2, depth: 0.6, height: 2, checkHeight: 1 },
  plant: { label: 'Plant', width: 0.5, depth: 0.5, height: 0.9, checkHeight: 0.6 },
  other: { label: 'Other', width: 1, depth: 0.6, height: 0.8, checkHeight: 0.8 },
};

export function newFurniture(kind: FurnitureKind, room: Room): Furniture {
  const type = FURNITURE_TYPES[kind];
  const size = {
    width: Math.min(type.width, room.width),
    depth: Math.min(type.depth, room.depth),
  };
  const item: Furniture = {
    id: newId(),
    kind,
    name: type.label,
    ...size,
    height: type.height,
    rotation: 0,
    x: (room.width - size.width) / 2,
    y: (room.depth - size.depth) / 2,
  };
  // Prefer a free place, scanning outward from the centre so that new pieces do not stack up.
  const taken = [...room.furniture.map(footprint), ...room.zones];
  let best: { x: number; y: number; distance: number } | null = null;
  for (let y = 0; y <= room.depth - size.depth + 1e-9; y += 0.1) {
    for (let x = 0; x <= room.width - size.width + 1e-9; x += 0.1) {
      if (taken.some((other) => overlaps({ x, y, ...size }, other))) continue;
      const distance = Math.hypot(x - item.x, y - item.y);
      if (!best || distance < best.distance - 1e-9) best = { x, y, distance };
    }
  }
  return best ? { ...item, x: best.x, y: best.y } : item;
}

export function newWindow(room: Room): RoomWindow {
  const width = Math.min(1.2, room.width);
  const height = Math.min(1.2, room.height - 0.3);
  return {
    id: newId(),
    wall: 'top',
    offset: (room.width - width) / 2,
    width,
    height,
    sill: Math.min(0.9, room.height - height),
    skyline: 0,
  };
}

export function blankRoom(place: Place = city('New York')): Room {
  const room: Room = {
    id: newId(),
    name: 'My room',
    width: 4,
    depth: 3.5,
    height: 2.5,
    wallThickness: 0.15,
    bearing: 180,
    place,
    windows: [],
    furniture: [],
    zones: [],
    spot: { x: 2, y: 1.2 },
    updatedAt: 0,
  };
  return { ...room, windows: [newWindow(room)] };
}

/** What is left of a side, without the rounding noise that would shift items by a hair. */
const left = (side: number, used: number) => Math.round((side - used) * 1e9) / 1e9;

const within = (value: number, [low, high]: readonly [number, number]) => clamp(value, low, high);

/**
 * Brings every dimension and position into its allowed range and inside the room. Applied after
 * each edit, so the simulation never sees an impossible room.
 */
export function tidyRoom(room: Room): Room {
  const width = within(room.width, LIMITS.roomSide);
  const depth = within(room.depth, LIMITS.roomSide);
  const height = within(room.height, LIMITS.roomHeight);
  const size = { width, depth };
  return {
    ...room,
    width,
    depth,
    height,
    wallThickness: within(room.wallThickness, LIMITS.wallThickness),
    bearing: ((room.bearing % 360) + 360) % 360,
    windows: room.windows.map((w) => {
      const length = wallLength(size, w.wall);
      const windowWidth = clamp(w.width, LIMITS.windowWidth[0], length);
      const windowHeight = clamp(w.height, LIMITS.windowHeight[0], height);
      return {
        ...w,
        width: windowWidth,
        height: windowHeight,
        offset: clamp(w.offset, 0, left(length, windowWidth)),
        sill: clamp(w.sill, 0, left(height, windowHeight)),
        skyline: within(w.skyline, LIMITS.skyline),
      };
    }),
    furniture: room.furniture.map((item) => {
      const turned = item.rotation === 90 || item.rotation === 270;
      const most = LIMITS.furnitureSide[1];
      const next = {
        ...item,
        width: clamp(item.width, LIMITS.furnitureSide[0], Math.min(most, turned ? depth : width)),
        depth: clamp(item.depth, LIMITS.furnitureSide[0], Math.min(most, turned ? width : depth)),
        height: within(item.height, LIMITS.furnitureHeight),
      };
      const taken = footprint(next);
      return {
        ...next,
        x: clamp(item.x, 0, left(width, taken.width)),
        y: clamp(item.y, 0, left(depth, taken.depth)),
      };
    }),
    zones: room.zones.map((zone) => {
      const zoneWidth = clamp(zone.width, LIMITS.zoneSide[0], width);
      const zoneDepth = clamp(zone.depth, LIMITS.zoneSide[0], depth);
      return {
        ...zone,
        width: zoneWidth,
        depth: zoneDepth,
        x: clamp(zone.x, 0, left(width, zoneWidth)),
        y: clamp(zone.y, 0, left(depth, zoneDepth)),
      };
    }),
    spot: { x: clamp(room.spot.x, 0, width), y: clamp(room.spot.y, 0, depth) },
  };
}

/** A copy with new ids, so that the two rooms can be edited and stored independently. */
export function duplicateRoom(room: Room, name = `${room.name} copy`): Room {
  return {
    ...structuredClone(room),
    id: newId(),
    name: name.slice(0, LIMITS.name),
    windows: room.windows.map((w) => ({ ...w, id: newId() })),
    furniture: room.furniture.map((f) => ({ ...f, id: newId() })),
    zones: room.zones.map((z) => ({ ...z, id: newId() })),
  };
}
