import type { WallId } from '../rooms/model';
import { wrapDegrees } from '../solar/position';

/**
 * Room coordinates: x runs right across the plan, y runs down it and z runs up from the floor,
 * in metres from the top-left corner. The top wall faces the compass direction `bearing`.
 */
export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

const RAD = Math.PI / 180;

/** Unit vector pointing from the room towards the sun. */
export function sunVector(azimuth: number, elevation: number, bearing: number): Vec3 {
  const relative = (azimuth - bearing) * RAD;
  const horizontal = Math.cos(elevation * RAD);
  return {
    x: horizontal * Math.sin(relative),
    y: -horizontal * Math.cos(relative),
    z: Math.sin(elevation * RAD),
  };
}

const WALL_TURN: Record<WallId, number> = { top: 0, right: 90, bottom: 180, left: 270 };

/** Compass direction you face when looking out through a wall. */
export function wallBearing(wall: WallId, roomBearing: number): number {
  return wrapDegrees(roomBearing + WALL_TURN[wall]);
}

const COMPASS = [
  'north',
  'north-east',
  'east',
  'south-east',
  'south',
  'south-west',
  'west',
  'north-west',
] as const;

export function compassName(degrees: number): (typeof COMPASS)[number] {
  return COMPASS[Math.round(wrapDegrees(degrees) / 45) % 8] ?? 'north';
}

export function compassLetters(degrees: number): string {
  return compassName(degrees)
    .split('-')
    .map((word) => word.charAt(0).toUpperCase())
    .join('');
}
