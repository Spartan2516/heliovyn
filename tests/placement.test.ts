import { describe, expect, it } from 'vitest';
import { explain, litPeriods } from '../src/placement/explain';
import { ExposureField } from '../src/placement/field';
import {
  WEIGHTS,
  inHours,
  optimize,
  ruleBroken,
  sunlightFit,
  touchedWalls,
  windowStrips,
  type Request,
} from '../src/placement/optimize';
import { EXAMPLES } from '../src/rooms/examples';
import { footprint, isInside, overlaps } from '../src/rooms/model';
import { DETAIL, exposeGrid, finish } from '../src/simulation/exposure';
import { sunSteps } from '../src/simulation/steps';
import { furniture, random, room } from './helpers';

const hours = [{ from: 540, to: 1020 }];
const rules = { againstWall: false, keepWindowsClear: false, mayTurn: true, gap: 0 };
const request = (change: Partial<Request> = {}): Request => {
  const item = furniture();
  return {
    room: room({ furniture: [item] }),
    item,
    goal: { aim: 'avoid', hours, height: 0.75 },
    rules,
    dates: ['2026-12-21'],
    settings: DETAIL.standard,
    ...change,
  };
};

describe('average under a footprint', () => {
  it('matches adding up the cells, including partly covered ones', () => {
    const next = random(3);
    const minutes = Float32Array.from({ length: 12 * 9 }, () => next() * 100);
    const grid = { columns: 12, rows: 9, cellWidth: 0.5, cellDepth: 0.5, minutes };
    const field = new ExposureField(grid);
    for (let i = 0; i < 200; i++) {
      const width = 0.05 + next() * 3;
      const depth = 0.05 + next() * 3;
      const rect = { x: next() * (6 - width), y: next() * (4.5 - depth), width, depth };
      let sum = 0;
      minutes.forEach((value, k) => {
        const x = (k % 12) * 0.5;
        const y = Math.floor(k / 12) * 0.5;
        const across = Math.min(x + 0.5, rect.x + width) - Math.max(x, rect.x);
        const down = Math.min(y + 0.5, rect.y + depth) - Math.max(y, rect.y);
        if (across > 0 && down > 0) sum += value * across * down;
      });
      expect(field.average(rect)).toBeCloseTo(sum / (width * depth), 4);
    }
  });
});

describe('scoring', () => {
  it('ranks exposure by the aim', () => {
    expect(sunlightFit('seek', 60, 120)).toBe(0.5);
    expect(sunlightFit('avoid', 30, 120)).toBe(0.75);
    expect(sunlightFit('balance', 60, 120)).toBe(1);
    expect(sunlightFit('balance', 120, 120)).toBe(0);
    expect(sunlightFit('avoid', 0, 0)).toBe(1);
    expect(sunlightFit('seek', 0, 0)).toBe(0);
  });

  it('has weights that add up to one', () => {
    expect(WEIGHTS.sunlight + WEIGHTS.wall + WEIGHTS.nearby).toBeCloseTo(1);
  });

  it('includes the start of a period and not its end', () => {
    expect(inHours(540, hours)).toBe(true);
    expect(inHours(1020, hours)).toBe(false);
    expect(inHours(1200, [...hours, { from: 1180, to: 1260 }])).toBe(true);
  });
});

describe('rules', () => {
  const base = request();
  const at = (x: number, y: number) => ({ x, y, width: 1.2, depth: 0.6 });

  it('keeps furniture inside the room', () => {
    expect(ruleBroken(base, at(0, 0))).toBeNull();
    expect(ruleBroken(base, at(3, 0))).toMatch(/inside the room/);
  });

  it('avoids blocked areas and other furniture, with a gap', () => {
    const zone = { id: 'z', name: 'Door', x: 0, y: 0, width: 1, depth: 1 };
    const bed = furniture({ id: 'bed', name: 'Bed', x: 2.8, y: 0, width: 1.2, depth: 2 });
    const busy = request({
      room: room({ furniture: [furniture(), bed], zones: [zone] }),
      rules: { ...rules, gap: 0.3 },
    });
    expect(ruleBroken(busy, at(0.5, 0.5))).toMatch(/Door/);
    expect(ruleBroken(busy, at(1.5, 0))).toMatch(/too close to “Bed”/);
    expect(ruleBroken(busy, at(1.2, 0))).toBeNull();
    // It may stand where it stands already.
    expect(ruleBroken(busy, at(1, 1))).toBeNull();
  });

  it('can demand a wall', () => {
    const strict = request({ rules: { ...rules, againstWall: true } });
    expect(ruleBroken(strict, at(1, 1))).toMatch(/against a wall/);
    expect(ruleBroken(strict, at(1, 2.4))).toBeNull();
    expect(touchedWalls(room(), at(0, 0))).toEqual(['top', 'left']);
  });

  it('keeps only tall furniture away from windows', () => {
    const r = room();
    expect(windowStrips(r, 0.75)).toEqual([]);
    expect(windowStrips(r, 1.8)).toEqual([{ x: 1, y: 0, width: 2, depth: 0.5 }]);
    const tall = request({
      item: furniture({ height: 1.8 }),
      rules: { ...rules, keepWindowsClear: true },
    });
    expect(ruleBroken(tall, at(1, 0.2))).toMatch(/front of a window/);
    expect(ruleBroken(tall, at(1, 1))).toBeNull();
  });
});

describe('optimizer', () => {
  it('finds shade when avoiding and sun when seeking', () => {
    const avoid = finish(optimize(request()));
    const seek = finish(optimize(request({ goal: { aim: 'seek', hours, height: 0.75 } })));
    expect(avoid.best).toHaveLength(3);
    expect(avoid.best[0]?.minutes).toBeCloseTo(avoid.range.least, 0);
    expect(seek.best[0]?.minutes).toBeGreaterThan(0.9 * seek.range.most);
    expect(seek.best[0]?.minutes).toBeGreaterThan((avoid.best[0]?.minutes ?? 0) + 60);
  });

  it('aims for half of the available sun when balancing', () => {
    const plan = finish(optimize(request({ goal: { aim: 'balance', hours, height: 0.75 } })));
    const best = plan.best[0]?.minutes ?? 0;
    expect(Math.abs(best / plan.range.most - 0.5)).toBeLessThan(0.1);
  });

  it.each(EXAMPLES)('obeys every rule in “$room.name”', ({ room: r, suggestion }) => {
    const item = r.furniture.find((f) => f.id === suggestion.item);
    if (!item) throw new Error('The example names furniture that is not there.');
    const given: Request = {
      room: r,
      item,
      goal: { aim: suggestion.aim, hours: suggestion.hours, height: 0.75 },
      rules: suggestion.rules,
      dates: ['2026-03-20'],
      settings: DETAIL.standard,
    };
    const plan = finish(optimize(given));
    expect(plan.best).toHaveLength(3);
    const rects = plan.best.map((place) => footprint({ ...item, ...place }));
    for (const rect of rects) {
      expect(isInside(rect, r)).toBe(true);
      expect(ruleBroken(given, rect)).toBeNull();
    }
    expect(overlaps(rects[0] ?? rects[1]!, rects[1]!)).toBe(false);
    const scores = plan.best.map((p) => p.score);
    expect(scores).toEqual([...scores].sort((a, b) => b - a));
    expect(scores[0]).toBeGreaterThan(plan.current?.score ?? 100);
  });

  it('returns the best score of all the positions it compared', () => {
    const given = request({
      settings: { cell: 0.25, step: 10 },
      rules: { ...rules, mayTurn: false },
    });
    const plan = finish(optimize(given));
    const steps = sunSteps(given.room, '2026-12-21', 10).filter((s) => inHours(s.clock, hours));
    const field = new ExposureField(finish(exposeGrid(given.room, steps, 0.75, 0.25)));
    let best = -Infinity;
    let count = 0;
    for (let y = 0; y <= 2.4 + 1e-9; y = y === 2.4 ? 9 : Math.min(2.4, y + 0.25)) {
      for (let x = 0; x <= 2.8 + 1e-9; x = x === 2.8 ? 9 : Math.min(2.8, x + 0.25)) {
        count++;
        const rect = { x, y, width: 1.2, depth: 0.6 };
        const walls = touchedWalls(given.room, rect);
        const wall = walls.includes('top') ? 1 : walls.length ? 0.5 : 0;
        const near = 1 - Math.hypot(x - 1, y - 1) / Math.hypot(4, 3);
        const fit = sunlightFit('avoid', field.average(rect), plan.range.most);
        best = Math.max(best, 100 * (0.9 * fit + 0.07 * wall + 0.03 * near));
      }
    }
    expect(plan.compared).toBe(count);
    expect(plan.best[0]?.score).toBeCloseTo(best, 6);
  });

  it('gives the same answer every time', () => {
    expect(finish(optimize(request()))).toEqual(finish(optimize(request())));
  });

  it('only turns furniture when allowed', () => {
    const fixed = finish(optimize(request({ rules: { ...rules, mayTurn: false } })));
    expect(fixed.best.every((p) => p.rotation === 0)).toBe(true);
    const free = finish(optimize(request()));
    expect(free.compared).toBeGreaterThan(fixed.compared);
  });

  it('returns nothing when nothing fits', () => {
    const big = furniture({ x: 0, y: 0, width: 3.9, depth: 2.9 });
    const zone = { id: 'z', name: 'Pillar', x: 1.8, y: 1.3, width: 0.4, depth: 0.4 };
    const plan = finish(
      optimize(request({ item: big, room: room({ furniture: [big], zones: [zone] }) })),
    );
    expect(plan.best).toEqual([]);
    expect(plan.compared).toBe(0);
    expect(plan.currentIssue).toMatch(/Pillar/);
  });

  it('averages over several dates', () => {
    const minutes = (dates: string[]) => finish(optimize(request({ dates }))).current?.minutes ?? 0;
    const each = ['2026-03-20', '2026-06-21', '2026-12-21'];
    const mean = each.reduce((sum, date) => sum + minutes([date]), 0) / 3;
    expect(minutes(each)).toBeCloseTo(mean, 3);
  });

  it('places a piece that is not in the room yet', () => {
    const plan = finish(optimize(request({ item: furniture({ id: 'new' }), room: room() })));
    expect(plan.current).toBeNull();
    expect(plan.best).toHaveLength(3);
  });
});

describe('explanations', () => {
  it('groups lit moments into periods', () => {
    const share = [0, 0.5, 0.6, 0, 0.05, 0.4];
    const timeline = share.map((s, i) => ({ clock: 605 + i * 10, share: s }));
    expect(litPeriods(timeline)).toEqual([
      { from: 610, to: 630 },
      { from: 650, to: 660 },
    ]);
    expect(litPeriods([])).toEqual([]);
  });

  it('states measured differences', () => {
    const given = request();
    const plan = finish(optimize(given));
    const text = explain(plan.best[0]!, plan, given.goal, 1).join(' ');
    expect(text).toMatch(/less than where it was/);
    const same = explain(plan.current!, plan, given.goal, 1).join(' ');
    expect(same).toMatch(/About the same sun/);
    expect(same).toMatch(/Stands free of the walls/);
  });

  it('says so when no sun reaches the room', () => {
    const given = request({ goal: { aim: 'seek', hours: [{ from: 0, to: 60 }], height: 0.75 } });
    const plan = finish(optimize(given));
    expect(explain(plan.best[0]!, plan, given.goal, 1)[0]).toMatch(/No direct sun reaches/);
  });
});
