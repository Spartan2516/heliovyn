import type { Room, RoomWindow, WallId } from '../rooms/model';
import type { Vec3 } from './coords';

type RoomShape = Pick<Room, 'width' | 'depth' | 'wallThickness'>;

/** Outward normal of each wall as seen on the plan, and the axis that runs along it. */
const NORMAL: Record<WallId, { x: number; y: number }> = {
  top: { x: 0, y: -1 },
  right: { x: 1, y: 0 },
  bottom: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
};

/** Distance from a point in the room to a wall's inner face. */
export function distanceToWall(
  room: Pick<Room, 'width' | 'depth'>,
  wall: WallId,
  x: number,
  y: number,
): number {
  if (wall === 'top') return y;
  if (wall === 'bottom') return room.depth - y;
  if (wall === 'left') return x;
  return room.width - x;
}

/**
 * Does a ray from a point inside the room towards the sun leave through this window? The ray must
 * pass through the opening at both the inner and the outer face of the wall, so thick walls shade
 * their own windows.
 *
 * This is the plain three-dimensional definition. The simulation uses `beamThrough`, an algebraic
 * rearrangement of the same test, and the tests check that the two always agree.
 */
export function rayLeavesThrough(
  room: RoomShape,
  window: RoomWindow,
  from: Vec3,
  toSun: Vec3,
): boolean {
  const normal = NORMAL[window.wall];
  const approach = toSun.x * normal.x + toSun.y * normal.y;
  if (approach <= 1e-9 || toSun.z <= 0) return false;
  if (Math.asin(Math.min(1, toSun.z)) * (180 / Math.PI) < window.skyline) return false;
  const inner = distanceToWall(room, window.wall, from.x, from.y);
  return [inner, inner + room.wallThickness].every((distance) => {
    const t = distance / approach;
    const along = normal.x === 0 ? from.x + t * toSun.x : from.y + t * toSun.y;
    const z = from.z + t * toSun.z;
    return (
      along >= window.offset &&
      along <= window.offset + window.width &&
      z >= window.sill &&
      z <= window.sill + window.height
    );
  });
}

/**
 * Sunlight entering one window at one moment, cut by a horizontal plane. With n the distance of a
 * point from the wall and u its position along the wall, the point is lit exactly when
 * nearest <= n <= farthest and low <= u + slope * n <= high. That is a parallelogram.
 */
export interface Beam {
  wall: WallId;
  nearest: number;
  farthest: number;
  low: number;
  high: number;
  slope: number;
}

/**
 * The part of a window that light can get through at one moment, seen on the inner face of the
 * wall. A thick wall hides a strip on one side and at the top.
 */
export interface Aperture {
  low: number;
  high: number;
  bottom: number;
  top: number;
  /** Change along the wall, and in height, per metre travelled towards the wall. */
  slope: number;
  rise: number;
}

export function apertureAt(
  room: RoomShape,
  window: RoomWindow,
  toSun: Vec3,
  elevation: number,
): Aperture | null {
  const normal = NORMAL[window.wall];
  const approach = toSun.x * normal.x + toSun.y * normal.y;
  if (approach <= 1e-9 || toSun.z <= 0 || elevation < window.skyline) return null;
  const slope = (normal.x === 0 ? toSun.x : toSun.y) / approach;
  const rise = toSun.z / approach;
  const shift = slope * room.wallThickness;
  const low = window.offset + Math.max(0, -shift);
  const high = window.offset + window.width - Math.max(0, shift);
  const bottom = window.sill;
  const top = window.sill + window.height - rise * room.wallThickness;
  return low < high && bottom < top ? { low, high, bottom, top, slope, rise } : null;
}

/** Solves the ray test for all points at one height at once. Null when no sun gets through. */
export function beamThrough(
  room: RoomShape,
  window: RoomWindow,
  toSun: Vec3,
  elevation: number,
  height: number,
): Beam | null {
  const aperture = apertureAt(room, window, toSun, elevation);
  if (!aperture) return null;
  const { low, high, bottom, top, slope, rise } = aperture;
  const nearest = Math.max(0, (bottom - height) / rise);
  const farthest = (top - height) / rise;
  return farthest > nearest ? { wall: window.wall, nearest, farthest, low, high, slope } : null;
}

export function beamLights(
  room: Pick<Room, 'width' | 'depth'>,
  beam: Beam,
  x: number,
  y: number,
): boolean {
  const n = distanceToWall(room, beam.wall, x, y);
  if (n < beam.nearest || n > beam.farthest) return false;
  const u = (beam.wall === 'top' || beam.wall === 'bottom' ? x : y) + beam.slope * n;
  return u >= beam.low && u <= beam.high;
}

export interface Point {
  x: number;
  y: number;
}

/** Point on the plan at distance n from a wall and position u along it. */
export function fromWall(
  room: Pick<Room, 'width' | 'depth'>,
  wall: WallId,
  n: number,
  u: number,
): Point {
  if (wall === 'top') return { x: u, y: n };
  if (wall === 'bottom') return { x: u, y: room.depth - n };
  if (wall === 'left') return { x: n, y: u };
  return { x: room.width - n, y: u };
}

/** Outline of the lit patch on the plan, clipped to the room. Empty when it misses the room. */
export function beamOutline(room: Pick<Room, 'width' | 'depth'>, beam: Beam): Point[] {
  const corner = (n: number, edge: number) => fromWall(room, beam.wall, n, edge - beam.slope * n);
  return clipToRect(
    [
      corner(beam.nearest, beam.low),
      corner(beam.nearest, beam.high),
      corner(beam.farthest, beam.high),
      corner(beam.farthest, beam.low),
    ],
    room.width,
    room.depth,
  );
}

/** Sutherland-Hodgman clipping of a convex polygon to the rectangle from 0,0 to width,depth. */
export function clipToRect(polygon: Point[], width: number, depth: number): Point[] {
  const sides: ((p: Point) => number)[] = [
    (p) => p.x,
    (p) => width - p.x,
    (p) => p.y,
    (p) => depth - p.y,
  ];
  let points = polygon;
  for (const inside of sides) {
    const next: Point[] = [];
    points.forEach((current, i) => {
      const previous = points[(i + points.length - 1) % points.length] ?? current;
      const a = inside(previous);
      const b = inside(current);
      if (a >= 0 !== b >= 0) {
        const t = a / (a - b);
        next.push({
          x: previous.x + t * (current.x - previous.x),
          y: previous.y + t * (current.y - previous.y),
        });
      }
      if (b >= 0) next.push(current);
    });
    points = next;
  }
  return points.length >= 3 ? points : [];
}

export function polygonArea(points: Point[]): number {
  let twice = 0;
  points.forEach((p, i) => {
    const q = points[(i + 1) % points.length] ?? p;
    twice += p.x * q.y - q.x * p.y;
  });
  return Math.abs(twice) / 2;
}
