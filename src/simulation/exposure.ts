import type { Room } from '../rooms/model';
import type { IsoDate } from '../solar/time';
import { beamsAt, sunSteps, type SunStep } from './steps';

export interface Settings {
  /** Distance between sampled points, in metres. */
  cell: number;
  /** Time between sampled moments, in minutes. */
  step: number;
}

export type Detail = 'quick' | 'standard' | 'fine';

export const DETAIL: Record<Detail, Settings & { label: string }> = {
  quick: { label: 'Quick', cell: 0.2, step: 10 },
  standard: { label: 'Standard', cell: 0.1, step: 5 },
  fine: { label: 'Fine', cell: 0.05, step: 2 },
};

/** Minutes of direct sun for each cell of a grid that exactly covers the room, row by row. */
export interface ExposureGrid {
  columns: number;
  rows: number;
  cellWidth: number;
  cellDepth: number;
  minutes: Float32Array;
}

export function gridFor(room: Pick<Room, 'width' | 'depth'>, cell: number): ExposureGrid {
  const columns = Math.max(1, Math.round(room.width / cell));
  const rows = Math.max(1, Math.round(room.depth / cell));
  return {
    columns,
    rows,
    cellWidth: room.width / columns,
    cellDepth: room.depth / rows,
    minutes: new Float32Array(columns * rows),
  };
}

/**
 * Long calculations are generators that yield their progress from 0 to 1. The worker pauses at
 * each yield to report it and to check whether the job was cancelled.
 */
export type Job<T> = Generator<number, T>;

export function finish<T>(job: Job<T>): T {
  for (;;) {
    const next = job.next();
    if (next.done) return next.value;
  }
}

/**
 * Tests every cell centre at every step against every window and adds up the lit minutes.
 * `share` receives the fraction of the room that is lit at each step.
 */
export function* exposeGrid(
  room: Room,
  steps: SunStep[],
  height: number,
  cell: number,
  share?: Float32Array,
): Job<ExposureGrid> {
  const grid = gridFor(room, cell);
  const { columns, rows, cellWidth, cellDepth, minutes } = grid;
  // Remembers the last step that lit each cell, so overlapping beams count once.
  const litAt = new Int32Array(columns * rows).fill(-1);
  for (let s = 0; s < steps.length; s++) {
    const step = steps[s];
    if (!step) break;
    let lit = 0;
    for (const { wall, nearest, farthest, low, high, slope } of beamsAt(room, step, height)) {
      const alongX = wall === 'top' || wall === 'bottom';
      const flipped = wall === 'bottom' || wall === 'right';
      for (let row = 0, index = 0; row < rows; row++) {
        const y = (row + 0.5) * cellDepth;
        for (let column = 0; column < columns; column++, index++) {
          const x = (column + 0.5) * cellWidth;
          const n = alongX ? (flipped ? room.depth - y : y) : flipped ? room.width - x : x;
          if (n < nearest || n > farthest) continue;
          const u = (alongX ? x : y) + slope * n;
          if (u < low || u > high || litAt[index] === s) continue;
          litAt[index] = s;
          minutes[index] = (minutes[index] ?? 0) + step.minutes;
          lit++;
        }
      }
    }
    if (share) share[s] = lit / minutes.length;
    if (s % 8 === 7) yield (s + 1) / steps.length;
  }
  return grid;
}

export interface DayExposure {
  date: IsoDate;
  grid: ExposureGrid;
  /** Fraction of the sampled plane in direct sun, for each moment the sun is up. */
  timeline: { clock: number; elapsed: number; share: number }[];
  summary: DaySummary;
}

export interface DaySummary {
  /** Average over the room, in minutes. */
  average: number;
  /** The sunniest sampled point, in minutes. */
  most: number;
  /** Fraction of the room with at least one hour of direct sun. */
  overAnHour: number;
  /** Clock times, or null when no direct sun enters. */
  firstLight: number | null;
  lastLight: number | null;
  /** When the largest part of the room is lit. */
  peak: { clock: number; share: number } | null;
}

export function* exposeDay(
  room: Room,
  date: IsoDate,
  height: number,
  settings: Settings,
): Job<DayExposure> {
  const steps = sunSteps(room, date, settings.step);
  const share = new Float32Array(steps.length);
  const grid = yield* exposeGrid(room, steps, height, settings.cell, share);
  const timeline = steps.map((step, i) => ({
    clock: step.clock,
    elapsed: step.elapsed,
    share: share[i] ?? 0,
  }));
  return { date, grid, timeline, summary: summarise(grid, timeline) };
}

function summarise(grid: ExposureGrid, timeline: DayExposure['timeline']): DaySummary {
  let total = 0;
  let most = 0;
  let over = 0;
  for (const minutes of grid.minutes) {
    total += minutes;
    most = Math.max(most, minutes);
    if (minutes >= 60 - 1e-3) over++;
  }
  const lit = timeline.filter((moment) => moment.share > 0);
  let peak: DaySummary['peak'] = null;
  for (const { clock, share } of lit) if (!peak || share > peak.share) peak = { clock, share };
  return {
    average: total / grid.minutes.length,
    most,
    overAnHour: over / grid.minutes.length,
    firstLight: lit[0]?.clock ?? null,
    lastLight: lit.at(-1)?.clock ?? null,
    peak,
  };
}
