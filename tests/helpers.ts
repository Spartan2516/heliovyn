import { blankRoom, type Furniture, type Room, type RoomWindow } from '../src/rooms/model';
import { city } from '../src/solar/cities';
import type { SunStep } from '../src/simulation/steps';
import { sunVector } from '../src/geometry/coords';

export const window = (change: Partial<RoomWindow> = {}): RoomWindow => ({
  id: 'w1',
  wall: 'top',
  offset: 1,
  width: 2,
  height: 1,
  sill: 1,
  skyline: 0,
  ...change,
});

export const furniture = (change: Partial<Furniture> = {}): Furniture => ({
  id: 'f1',
  kind: 'desk',
  name: 'Desk',
  x: 1,
  y: 1,
  width: 1.2,
  depth: 0.6,
  height: 0.75,
  rotation: 0,
  ...change,
});

/** 4 m by 3 m with thin walls, so that expected results can be worked out by hand. */
export const room = (change: Partial<Room> = {}): Room => ({
  ...blankRoom(city('New York')),
  id: 'r1',
  width: 4,
  depth: 3,
  height: 2.5,
  wallThickness: 0,
  bearing: 180,
  windows: [window()],
  ...change,
});

export const step = (azimuth: number, elevation: number, bearing = 180, minutes = 5): SunStep => ({
  elapsed: 600,
  clock: 600,
  minutes,
  elevation,
  toSun: sunVector(azimuth, elevation, bearing),
});

/** Repeatable pseudo-random numbers (mulberry32). */
export function random(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
