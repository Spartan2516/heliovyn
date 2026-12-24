import { sunVector, type Vec3 } from '../geometry/coords';
import { beamThrough, type Beam } from '../geometry/rays';
import type { Room } from '../rooms/model';
import { sunAt } from '../solar/day';
import { localDay, wallClock, type IsoDate } from '../solar/time';

/** One moment at which the sun is up, standing for a short span of time around it. */
export interface SunStep {
  /** Real minutes since local midnight. */
  elapsed: number;
  /** Clock reading in minutes after midnight. */
  clock: number;
  /** How many minutes this moment stands for. */
  minutes: number;
  elevation: number;
  toSun: Vec3;
}

/**
 * Splits a day into equal spans and samples the sun at the middle of each one. Only spans with
 * the sun's centre above the horizon are kept.
 */
export function sunSteps(
  room: Pick<Room, 'place' | 'bearing'>,
  date: IsoDate,
  stepMinutes: number,
): SunStep[] {
  const day = localDay(date, room.place.timeZone);
  const count = Math.max(1, Math.round(day.lengthMinutes / stepMinutes));
  const minutes = day.lengthMinutes / count;
  const steps: SunStep[] = [];
  for (let i = 0; i < count; i++) {
    const elapsed = (i + 0.5) * minutes;
    const { azimuth, elevation } = sunAt(day, room.place, elapsed);
    if (elevation <= 0) continue;
    steps.push({
      elapsed,
      clock: wallClock(day, elapsed),
      minutes,
      elevation,
      toSun: sunVector(azimuth, elevation, room.bearing),
    });
  }
  return steps;
}

export function beamsAt(room: Room, step: SunStep, height: number): Beam[] {
  const beams: Beam[] = [];
  for (const window of room.windows) {
    const beam = beamThrough(room, window, step.toSun, step.elevation, height);
    if (beam) beams.push(beam);
  }
  return beams;
}
