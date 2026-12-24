/** Converting between wall-clock time in an IANA time zone and universal time. */

export const MINUTE = 60_000;

const formatters = new Map<string, Intl.DateTimeFormat>();

function formatter(timeZone: string): Intl.DateTimeFormat {
  let found = formatters.get(timeZone);
  if (!found) {
    found = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      second: 'numeric',
    });
    formatters.set(timeZone, found);
  }
  return found;
}

export function isTimeZone(timeZone: string): boolean {
  try {
    formatter(timeZone);
    return true;
  } catch {
    return false;
  }
}

/** Local time minus universal time at an instant, in minutes. */
export function zoneOffset(utcMs: number, timeZone: string): number {
  const parts: Record<string, number> = {};
  for (const { type, value } of formatter(timeZone).formatToParts(utcMs)) {
    parts[type] = Number(value);
  }
  const { year = 0, month = 1, day = 1, hour = 0, minute = 0, second = 0 } = parts;
  const local = Date.UTC(year, month - 1, day, hour, minute, second);
  return Math.round((local - Math.floor(utcMs / 1000) * 1000) / MINUTE);
}

/** A calendar date as YYYY-MM-DD. */
export type IsoDate = string;

export const MIN_YEAR = 2000;
export const MAX_YEAR = 2099;

export function isIsoDate(value: unknown): value is IsoDate {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const ms = Date.parse(`${value}T00:00:00Z`);
  if (Number.isNaN(ms) || new Date(ms).toISOString().slice(0, 10) !== value) return false;
  const year = Number(value.slice(0, 4));
  return year >= MIN_YEAR && year <= MAX_YEAR;
}

export function addDays(date: IsoDate, days: number): IsoDate {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * 1440 * MINUTE)
    .toISOString()
    .slice(0, 10);
}

/**
 * The instant at which clocks in the zone show the given date and minute of the day.
 * When clocks go forward, a skipped time maps to the same distance after the change. When they go
 * back, a repeated time maps to its first occurrence.
 */
export function localToUtc(date: IsoDate, minutes: number, timeZone: string): number {
  const wall = Date.parse(`${date}T00:00:00Z`) + minutes * MINUTE;
  // Offsets a day either side bracket any single change of the clocks.
  const before = zoneOffset(wall - 1440 * MINUTE, timeZone);
  const after = zoneOffset(wall + 1440 * MINUTE, timeZone);
  const first = wall - Math.max(before, after) * MINUTE;
  const second = wall - Math.min(before, after) * MINUTE;
  if (zoneOffset(first, timeZone) * MINUTE + first === wall) return first;
  if (zoneOffset(second, timeZone) * MINUTE + second === wall) return second;
  return wall - before * MINUTE;
}

export interface LocalDay {
  date: IsoDate;
  timeZone: string;
  /** The first instant of the day. */
  start: number;
  /** Usually 1440; 1380 or 1500 when the clocks change. */
  lengthMinutes: number;
  /** Elapsed minutes at which the clocks change, and by how much, if they do. */
  change: { at: number; by: number } | null;
}

export function localDay(date: IsoDate, timeZone: string): LocalDay {
  const start = localToUtc(date, 0, timeZone);
  const end = localToUtc(addDays(date, 1), 0, timeZone);
  const lengthMinutes = Math.round((end - start) / MINUTE);
  const startOffset = zoneOffset(start, timeZone);
  const by = zoneOffset(end - MINUTE, timeZone) - startOffset;
  let change: LocalDay['change'] = null;
  if (by !== 0) {
    let low = 0;
    let high = lengthMinutes - 1;
    while (high - low > 1) {
      const middle = (low + high) >> 1;
      if (zoneOffset(start + middle * MINUTE, timeZone) === startOffset) low = middle;
      else high = middle;
    }
    change = { at: high, by };
  }
  return { date, timeZone, start, lengthMinutes, change };
}

/** The clock reading, as minutes after midnight, a given number of real minutes into the day. */
export function wallClock(day: LocalDay, elapsed: number): number {
  const shifted = day.change && elapsed >= day.change.at ? elapsed + day.change.by : elapsed;
  return ((shifted % 1440) + 1440) % 1440;
}

/** Real minutes into the day when the clock first shows the given minutes after midnight. */
export function elapsedAt(day: LocalDay, minutes: number): number {
  const elapsed = (localToUtc(day.date, minutes, day.timeZone) - day.start) / MINUTE;
  return Math.max(0, Math.min(day.lengthMinutes, elapsed));
}

/** Today's date in the zone. */
export function todayIn(timeZone: string, now: number): IsoDate {
  return new Date(now + zoneOffset(now, timeZone) * MINUTE).toISOString().slice(0, 10);
}
