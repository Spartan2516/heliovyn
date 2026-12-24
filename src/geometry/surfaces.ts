import { WALLS, type Room, type RoomWindow, type WallId } from '../rooms/model';
import type { Vec3 } from './coords';
import { apertureAt, clipToRect, fromWall } from './rays';

export type SurfaceId = 'floor' | WallId;

export interface LightOnSurface {
  surface: SurfaceId;
  outline: Vec3[];
}

export interface Shaft {
  /** Corners of the opening, in order around it. */
  opening: Vec3[];
  /** Where the ray through each corner first meets the floor or a wall. */
  landing: Vec3[];
  patches: LightOnSurface[];
}

/** Coordinates within a surface: across and up for walls, x and y for the floor. */
const flat = (surface: SurfaceId, p: Vec3) =>
  surface === 'floor'
    ? { x: p.x, y: p.y }
    : { x: surface === 'top' || surface === 'bottom' ? p.x : p.y, y: p.z };

function solid(room: Room, surface: SurfaceId, p: { x: number; y: number }): Vec3 {
  if (surface === 'floor') return { x: p.x, y: p.y, z: 0 };
  return { ...fromWall(room, surface, 0, p.x), z: p.y };
}

/** Distance along the direction of travel to the plane of a surface, or null if moving away. */
function reach(room: Room, surface: SurfaceId, from: Vec3, travel: Vec3): number | null {
  const [gap, speed] = {
    floor: [from.z, -travel.z],
    top: [from.y, -travel.y],
    bottom: [room.depth - from.y, travel.y],
    left: [from.x, -travel.x],
    right: [room.width - from.x, travel.x],
  }[surface] as [number, number];
  return speed > 1e-9 ? gap / speed : null;
}

/**
 * Follows the light entering a window to the floor and walls it lands on. The room is convex, so
 * the part of each projected outline that lies within a surface is exactly what that surface gets.
 */
export function lightShaft(
  room: Room,
  window: RoomWindow,
  toSun: Vec3,
  elevation: number,
): Shaft | null {
  const aperture = apertureAt(room, window, toSun, elevation);
  if (!aperture) return null;
  const { low, high, bottom, top } = aperture;
  const travel = { x: -toSun.x, y: -toSun.y, z: -toSun.z };
  const at = (u: number, z: number): Vec3 => ({ ...fromWall(room, window.wall, 0, u), z });
  const opening = [at(low, bottom), at(high, bottom), at(high, top), at(low, top)];
  const surfaces: SurfaceId[] = ['floor', ...WALLS.filter((wall) => wall !== window.wall)];
  const move = (p: Vec3, t: number): Vec3 => ({
    x: p.x + travel.x * t,
    y: p.y + travel.y * t,
    z: p.z + travel.z * t,
  });
  const landing = opening.map((p) =>
    move(p, Math.min(...surfaces.map((s) => reach(room, s, p, travel) ?? Infinity))),
  );
  const patches: LightOnSurface[] = [];
  for (const surface of surfaces) {
    const projected = opening.map((p) => {
      const t = reach(room, surface, p, travel);
      return t === null ? null : flat(surface, move(p, t));
    });
    const points = projected.filter((p) => p !== null);
    if (points.length < 4) continue;
    const across = surface === 'left' || surface === 'right' ? room.depth : room.width;
    const outline = clipToRect(points, across, surface === 'floor' ? room.depth : room.height);
    if (outline.length)
      patches.push({ surface, outline: outline.map((p) => solid(room, surface, p)) });
  }
  return { opening, landing, patches };
}
