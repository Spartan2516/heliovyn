import { beamLights, type Point } from '../geometry/rays';
import type { Room } from '../rooms/model';
import { daysInYear } from '../solar/day';
import type { IsoDate } from '../solar/time';
import type { Job } from './exposure';
import { beamsAt, sunSteps } from './steps';

/** A stretch of direct sun, in clock minutes and in real minutes since midnight. */
export interface Period {
  from: number;
  to: number;
  elapsedFrom: number;
  elapsedTo: number;
}

export interface SpotDay {
  date: IsoDate;
  minutes: number;
  periods: Period[];
}

export function isLit(room: Room, step: Parameters<typeof beamsAt>[1], height: number, at: Point) {
  return beamsAt(room, step, height).some((beam) => beamLights(room, beam, at.x, at.y));
}

/** When direct sun reaches one point on one day, to about a minute. */
export function spotDay(room: Room, date: IsoDate, height: number, at: Point): SpotDay {
  const periods: Period[] = [];
  let minutes = 0;
  let open: Period | null = null;
  for (const step of sunSteps(room, date, 1)) {
    if (!isLit(room, step, height, at)) {
      open = null;
      continue;
    }
    minutes += step.minutes;
    const half = step.minutes / 2;
    if (open && step.elapsed - open.elapsedTo < 1) {
      open.to = step.clock + half;
      open.elapsedTo = step.elapsed + half;
    } else {
      open = {
        from: step.clock - half,
        to: step.clock + half,
        elapsedFrom: step.elapsed - half,
        elapsedTo: step.elapsed + half,
      };
      periods.push(open);
    }
  }
  return { date, minutes, periods };
}

export const YEAR_SLOTS = 96;

/** For each day and quarter hour of clock time: 0 night, 1 sun is up, 2 direct sun at the point. */
export interface SpotYear {
  year: number;
  days: number;
  state: Uint8Array;
  /** Minutes of direct sun on each day. */
  minutes: Float32Array;
}

export function* spotYear(room: Room, year: number, height: number, at: Point): Job<SpotYear> {
  const dates = daysInYear(year);
  const state = new Uint8Array(dates.length * YEAR_SLOTS);
  const minutes = new Float32Array(dates.length);
  for (const [d, date] of dates.entries()) {
    for (const step of sunSteps(room, date, 1440 / YEAR_SLOTS)) {
      const slot = d * YEAR_SLOTS + Math.floor(step.clock / (1440 / YEAR_SLOTS));
      const lit = isLit(room, step, height, at);
      if (lit) minutes[d] = (minutes[d] ?? 0) + step.minutes;
      state[slot] = Math.max(state[slot] ?? 0, lit ? 2 : 1);
    }
    if (d % 8 === 7) yield d / dates.length;
  }
  return { year, days: dates.length, state, minutes };
}
