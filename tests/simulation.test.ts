import { describe, expect, it } from 'vitest';
import { EXAMPLES } from '../src/rooms/examples';
import { city } from '../src/solar/cities';
import { rayLeavesThrough } from '../src/geometry/rays';
import { DETAIL, exposeDay, exposeGrid, finish, gridFor } from '../src/simulation/exposure';
import { YEAR_SLOTS, spotDay, spotYear } from '../src/simulation/spot';
import { sunSteps } from '../src/simulation/steps';
import { room, step, window } from './helpers';

const settings = DETAIL.standard;
const total = (values: Float32Array) => values.reduce((a, b) => a + b, 0);

describe('steps', () => {
  it('covers real daylight, on days of any length', () => {
    const r = room();
    for (const date of ['2026-03-08', '2026-06-21', '2026-11-01']) {
      const minutes = sunSteps(r, date, 5).reduce((sum, s) => sum + s.minutes, 0);
      expect(minutes).toBeGreaterThan(9 * 60);
      expect(minutes).toBeLessThan(15.3 * 60);
      expect(sunSteps(r, date, 5).every((s) => s.minutes === 5)).toBe(true);
    }
  });

  it('is empty in the polar night', () => {
    expect(sunSteps(room({ place: city('Tromsø') }), '2026-12-21', 5)).toEqual([]);
  });

  it('labels steps with the clock after a change to summer time', () => {
    const steps = sunSteps(room(), '2026-03-08', 5);
    expect(steps.every((s) => s.clock === s.elapsed + 60)).toBe(true);
  });
});

describe('exposure grid', () => {
  it('covers the room exactly with cells near the requested size', () => {
    const grid = gridFor({ width: 3.33, depth: 2.05 }, 0.1);
    expect(grid.columns * grid.cellWidth).toBeCloseTo(3.33);
    expect(grid.rows * grid.cellDepth).toBeCloseTo(2.05);
    expect(Math.abs(grid.cellWidth - 0.1)).toBeLessThan(0.01);
  });

  it('adds up time where the light falls', () => {
    const steps = [step(180, 45), step(180, 45), step(180, -1 + 90)];
    const grid = finish(exposeGrid(room(), steps.slice(0, 2), 0, 0.1));
    const at = (x: number, y: number) =>
      grid.minutes[Math.floor(y / 0.1) * grid.columns + Math.floor(x / 0.1)];
    expect(at(2.05, 1.55)).toBe(10);
    expect(at(2.05, 0.55)).toBe(0);
    // Two square metres at 100 cells each, 10 minutes per cell.
    expect(total(grid.minutes)).toBeCloseTo(2000);
  });

  it('matches a direct count with the plain ray test', () => {
    const example = EXAMPLES[1];
    if (!example) throw new Error('missing');
    const steps = sunSteps(example.room, '2026-11-20', 20);
    const grid = finish(exposeGrid(example.room, steps, 0.75, 0.25));
    grid.minutes.forEach((minutes, i) => {
      const from = {
        x: ((i % grid.columns) + 0.5) * grid.cellWidth,
        y: (Math.floor(i / grid.columns) + 0.5) * grid.cellDepth,
        z: 0.75,
      };
      const expected = steps
        .filter((s) =>
          example.room.windows.some((w) => rayLeavesThrough(example.room, w, from, s.toSun)),
        )
        .reduce((sum, s) => sum + s.minutes, 0);
      expect(minutes).toBeCloseTo(expected, 3);
    });
  });

  it('counts a point once when beams from two windows overlap', () => {
    const doubled = room({ windows: [window(), window({ id: 'w2' })] });
    expect(finish(exposeGrid(doubled, [step(180, 45)], 0, 0.1)).minutes).toEqual(
      finish(exposeGrid(room(), [step(180, 45)], 0, 0.1)).minutes,
    );
  });

  it('adds light from windows on different walls', () => {
    const second = window({ id: 'w2', wall: 'right', offset: 0.5 });
    const lit = (windows: ReturnType<typeof window>[]) =>
      total(finish(exposeDay(room({ windows }), '2026-12-21', 0.75, settings)).grid.minutes);
    expect(lit([window(), second])).toBeGreaterThan(lit([window()]));
    expect(lit([window(), second])).toBeLessThanOrEqual(lit([window()]) + lit([second]) + 1e-3);
  });

  it('is dark without windows, and at night', () => {
    const dark = finish(exposeDay(room({ windows: [] }), '2026-06-21', 0.75, settings));
    expect(dark.summary).toMatchObject({ average: 0, most: 0, firstLight: null, peak: null });
    const polar = finish(exposeDay(room({ place: city('Tromsø') }), '2026-12-21', 0.75, settings));
    expect(total(polar.grid.minutes)).toBe(0);
    expect(polar.timeline).toEqual([]);
  });

  it('gets morning sun from the east and evening sun from the west', () => {
    const east = finish(exposeDay(room({ bearing: 90 }), '2026-04-10', 0, settings)).summary;
    const west = finish(exposeDay(room({ bearing: 270 }), '2026-04-10', 0, settings)).summary;
    expect(east.peak?.clock).toBeLessThan(720);
    expect(west.peak?.clock).toBeGreaterThan(780);
  });

  it('gets no direct winter sun through a north window at 40° north', () => {
    const north = finish(exposeDay(room({ bearing: 0 }), '2026-12-21', 0, settings));
    expect(north.summary.most).toBe(0);
  });

  it('reaches deeper in winter than in summer through a south window', () => {
    const average = (date: string) => finish(exposeDay(room(), date, 0, settings)).summary.average;
    expect(average('2026-12-21')).toBeGreaterThan(2 * average('2026-06-21'));
  });

  it('gives the same result every time, and similar results at any detail', () => {
    const run = (detail: keyof typeof DETAIL) =>
      finish(exposeDay(room(), '2026-02-10', 0.75, DETAIL[detail]));
    expect(run('standard')).toEqual(run('standard'));
    const fine = run('fine').summary.average;
    expect(Math.abs(run('standard').summary.average / fine - 1)).toBeLessThan(0.02);
    expect(Math.abs(run('quick').summary.average / fine - 1)).toBeLessThan(0.05);
  });

  it('reports rising progress', () => {
    const job = exposeDay(room(), '2026-06-21', 0.75, settings);
    const seen: number[] = [];
    for (let next = job.next(); !next.done; next = job.next()) seen.push(next.value);
    expect(seen.length).toBeGreaterThan(5);
    expect(seen).toEqual([...seen].sort((a, b) => a - b));
    expect(seen.at(-1)).toBeLessThanOrEqual(1);
  });
});

describe('one spot', () => {
  it('agrees with the grid', () => {
    const r = room({ spot: { x: 2.05, y: 1.05 } });
    const { grid } = finish(exposeDay(r, '2026-02-10', 0.75, DETAIL.fine));
    const cell =
      grid.minutes[
        Math.floor(1.05 / grid.cellDepth) * grid.columns + Math.floor(2.05 / grid.cellWidth)
      ];
    expect(Math.abs(spotDay(r, '2026-02-10', 0.75, r.spot).minutes - (cell ?? 0))).toBeLessThan(12);
  });

  it('lists separate periods, which add up', () => {
    const r = room({
      windows: [window({ offset: 0.2, width: 0.8 }), window({ id: 'w2', offset: 3, width: 0.8 })],
    });
    const day = spotDay(r, '2026-12-21', 0.75, { x: 2, y: 1.6 });
    expect(day.periods).toHaveLength(2);
    const sum = day.periods.reduce((s, p) => s + p.to - p.from, 0);
    expect(sum).toBeCloseTo(day.minutes, 5);
  });

  it('covers a whole year', () => {
    const r = room();
    const year = finish(spotYear(r, 2028, 0, { x: 2, y: 2.4 }));
    expect(year.days).toBe(366);
    expect(year.state).toHaveLength(366 * YEAR_SLOTS);
    // Summer sun is too high to reach 2.4 m in, and winter sun does.
    expect(year.minutes[172]).toBe(0);
    expect(year.minutes[0]).toBeGreaterThan(0);
  });
});
