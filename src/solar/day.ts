import { sunPosition, type SunPosition } from './position';
import { MINUTE, addDays, type IsoDate, type LocalDay } from './time';

/** Elevation of the sun's centre at sunrise and sunset: refraction plus the sun's radius. */
export const HORIZON = -0.8333;

export interface Place {
  name: string;
  latitude: number;
  longitude: number;
  timeZone: string;
}

export type DayKind = 'normal' | 'midnight-sun' | 'polar-night';

export interface SunDay {
  kind: DayKind;
  /** Elapsed minutes since local midnight, or null if it does not happen on this date. */
  sunrise: number | null;
  sunset: number | null;
  /** Elapsed minutes at the sun's highest point. */
  noon: number;
  noonElevation: number;
  /** Minutes with the sun above the horizon. */
  daylight: number;
}

export function sunAt(day: LocalDay, place: Place, elapsed: number): SunPosition {
  return sunPosition(day.start + elapsed * MINUTE, place.latitude, place.longitude);
}

/**
 * Finds every horizon crossing by scanning the day, then refining by bisection. Scanning also
 * handles places near the polar circles, where the usual closed formulas break down.
 */
export function sunDay(day: LocalDay, place: Place): SunDay {
  const height = (t: number) => sunAt(day, place, t).geometricElevation - HORIZON;
  const step = 10;
  let sunrise: number | null = null;
  let sunset: number | null = null;
  let daylight = 0;
  let noon = 0;
  let best = -Infinity;
  let previous = height(0);
  for (let t = 0; t < day.lengthMinutes; t += step) {
    const next = Math.min(t + step, day.lengthMinutes);
    const value = height(next);
    if (previous > best) [best, noon] = [previous, t];
    if (previous > 0 === value > 0) {
      if (value > 0) daylight += next - t;
    } else {
      let low = t;
      let high = next;
      for (let i = 0; i < 16; i++) {
        const middle = (low + high) / 2;
        if (height(middle) > 0 === previous > 0) low = middle;
        else high = middle;
      }
      if (value > 0) {
        sunrise ??= high;
        daylight += next - high;
      } else {
        sunset = high;
        daylight += high - t;
      }
    }
    previous = value;
  }
  let low = Math.max(0, noon - step);
  let high = Math.min(day.lengthMinutes, noon + step);
  for (let i = 0; i < 24; i++) {
    const a = low + (high - low) / 3;
    const b = high - (high - low) / 3;
    if (height(a) < height(b)) low = a;
    else high = b;
  }
  noon = (low + high) / 2;
  const kind: DayKind =
    sunrise === null && sunset === null ? (best > 0 ? 'midnight-sun' : 'polar-night') : 'normal';
  return {
    kind,
    sunrise,
    sunset,
    noon,
    noonElevation: sunAt(day, place, noon).elevation,
    daylight,
  };
}

export type SeasonId = 'spring' | 'summer' | 'fall' | 'winter';

export interface Season {
  id: SeasonId;
  label: string;
  date: IsoDate;
}

/**
 * One representative date per season, on or next to the equinoxes and solstices, in the order the
 * local seasons follow one another. South of the equator the seasons are swapped.
 */
export function seasonsOf(year: number, latitude: number): Season[] {
  const south = latitude < 0;
  const dates: [string, SeasonId, SeasonId][] = [
    ['03-20', 'spring', 'fall'],
    ['06-21', 'summer', 'winter'],
    ['09-22', 'fall', 'spring'],
    ['12-21', 'winter', 'summer'],
  ];
  const label = { spring: 'Spring', summer: 'Summer', fall: 'Fall', winter: 'Winter' };
  const order: SeasonId[] = ['spring', 'summer', 'fall', 'winter'];
  return dates
    .map(([monthDay, north, southern]) => {
      const id = south ? southern : north;
      return { id, label: label[id], date: `${year}-${monthDay}` };
    })
    .sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
}

export function daysInYear(year: number): IsoDate[] {
  const days: IsoDate[] = [];
  for (let d = `${year}-01-01`; d.startsWith(String(year)); d = addDays(d, 1)) days.push(d);
  return days;
}
