import { beforeEach, describe, expect, it } from 'vitest';
import { goalOf, pieceFor, placementRequest } from '../src/app/placement';
import { roomReducer, setupFor, type RoomState } from '../src/app/state';
import { turnFurniture } from '../src/editor/PlanEditor';
import { snapRect } from '../src/editor/snap';
import { EXAMPLES } from '../src/rooms/examples';
import {
  RoomFileError,
  SCHEMA_VERSION,
  exportName,
  exportRooms,
  importRooms,
} from '../src/rooms/file';
import {
  FURNITURE_KINDS,
  blankRoom,
  duplicateRoom,
  footprint,
  isInside,
  newFurniture,
  overlaps,
  tidyRoom,
  type Room,
} from '../src/rooms/model';
import * as store from '../src/rooms/store';
import { formatLength, localUnits, metresToFeet, parseLength } from '../src/rooms/units';
import { formatDuration, joinWords } from '../src/ui/format';
import { RAMP, rampColor, scaleTop } from '../src/viz/palette';
import { furniture, room, window } from './helpers';

describe('units', () => {
  it('writes metric and imperial lengths', () => {
    expect(formatLength(3.456, 'metric')).toBe('3.46 m');
    expect(formatLength(1.8288, 'imperial')).toBe('6′ 0″');
    expect(formatLength(0.3683, 'imperial')).toBe('1′ 2½″');
    expect(formatLength(0.0127, 'imperial')).toBe('½″');
    expect(formatLength(0, 'imperial')).toBe('0″');
    // Rounds up to whole feet and never shows twelve inches.
    expect(formatLength(0.3047, 'imperial')).toBe('1′ 0″');
  });

  it.each([
    ['2.5', 'metric', 2.5],
    ['2,5 m', 'metric', 2.5],
    ['250cm', 'metric', 2.5],
    ['900 mm', 'imperial', 0.9],
    ['10', 'imperial', 3.048],
    ['11\' 6"', 'imperial', 3.5052],
    ['11′ 6½″', 'imperial', 3.5179],
    ['5 ft 3 in', 'metric', 1.6002],
    ['30"', 'metric', 0.762],
    ["8'", 'imperial', 2.4384],
    ['½″', 'imperial', 0.0127],
  ] as const)('reads %s (%s)', (text, units, metres) => {
    expect(parseLength(text, units)).toBeCloseTo(metres, 6);
  });

  it.each(['', 'wide', '-3', '3 yards', '1.2.3', "'"])('rejects “%s”', (text) => {
    expect(parseLength(text, 'metric')).toBeNull();
  });

  it('survives writing and reading back', () => {
    for (let metres = 0.1; metres < 8; metres += 0.0937) {
      expect(parseLength(formatLength(metres, 'metric'), 'metric')).toBeCloseTo(metres, 2);
      const back = parseLength(formatLength(metres, 'imperial'), 'imperial') ?? 0;
      expect(Math.abs(back - metres)).toBeLessThanOrEqual(0.0064);
    }
    expect(metresToFeet(0.3048)).toBeCloseTo(1);
  });

  it('picks units from the language', () => {
    expect(localUnits('en-US')).toBe('imperial');
    expect(localUnits('en-GB')).toBe('metric');
    expect(localUnits('fr')).toBe('metric');
  });
});

describe('room model', () => {
  it('keeps everything inside when the room shrinks', () => {
    const big = room({
      width: 1,
      depth: 2,
      windows: [window({ offset: 3, width: 3, height: 9, sill: 5 })],
      furniture: [furniture({ x: 9, y: 9, rotation: 90 })],
      zones: [{ id: 'z', name: 'Z', x: 5, y: 5, width: 9, depth: 9 }],
      bearing: -30,
      spot: { x: 9, y: 9 },
    });
    const tidy = tidyRoom(big);
    expect(tidy).toMatchObject({ width: 1.5, depth: 2, bearing: 330, spot: { x: 1.5, y: 2 } });
    expect(tidy.windows[0]).toMatchObject({ offset: 0, width: 1.5, height: 2.5, sill: 0 });
    expect(tidy.furniture.every((f) => isInside(footprint(f), tidy))).toBe(true);
    expect(tidy.zones.every((z) => isInside(z, tidy))).toBe(true);
    expect(tidyRoom(tidy)).toEqual(tidy);
  });

  it('ships examples that are already tidy and do not overlap', () => {
    for (const { room: r } of EXAMPLES) {
      expect(tidyRoom(r)).toEqual(r);
      const items = [...r.furniture.map(footprint), ...r.zones];
      items.forEach((a, i) => {
        for (const b of items.slice(i + 1)) expect(overlaps(a, b), r.name).toBe(false);
      });
    }
  });

  it('puts new furniture in free space', () => {
    let r: Room = { ...blankRoom(), width: 6, depth: 5 };
    for (const kind of FURNITURE_KINDS) {
      const next = newFurniture(kind, r);
      expect(r.furniture.some((f) => overlaps(footprint(f), footprint(next)))).toBe(false);
      r = { ...r, furniture: [...r.furniture, next] };
    }
    expect(tidyRoom(r)).toEqual(r);
  });

  it('turns furniture about its centre and back again', () => {
    const start = room({ furniture: [furniture()] });
    const once = turnFurniture(start, 'f1');
    const [before, after] = [start, once].map((r) => footprint(r.furniture[0] ?? furniture()));
    expect(after).toMatchObject({ width: 0.6, depth: 1.2 });
    expect((after?.x ?? 0) + 0.3).toBeCloseTo((before?.x ?? 0) + 0.6);
    let r = start;
    for (let i = 0; i < 4; i++) r = turnFurniture(r, 'f1');
    expect(r.furniture[0]?.rotation).toBe(0);
    expect(r.furniture[0]?.x).toBeCloseTo(1);
  });

  it('duplicates without sharing ids', () => {
    const original = EXAMPLES[0]?.room ?? room();
    const copy = duplicateRoom(original);
    expect(copy.name).toBe('Student bedroom copy');
    expect(copy.id).not.toBe(original.id);
    expect(copy.furniture[0]?.id).not.toBe(original.furniture[0]?.id);
    expect(copy.windows[0]).toMatchObject({ width: original.windows[0]?.width });
  });
});

describe('snapping', () => {
  const options = {
    room: { width: 4, depth: 3 },
    others: [{ x: 2, y: 0, width: 1, depth: 1 }],
    units: 'metric' as const,
    reach: 0.08,
    enabled: true,
  };
  const rect = { x: 0, y: 0, width: 1, depth: 0.5 };

  it('catches walls and neighbours', () => {
    const wall = snapRect({ ...rect, x: 0.06, y: 2.45 }, options);
    expect(wall.rect).toMatchObject({ x: 0, y: 2.5 });
    expect(wall.guides).toHaveLength(2);
    expect(snapRect({ ...rect, x: 0.95, y: 0.3 }, options).rect.x).toBeCloseTo(1);
  });

  it('otherwise uses the grid, or nothing when off', () => {
    expect(snapRect({ ...rect, x: 0.512, y: 1.733 }, options).rect.y).toBeCloseTo(1.75);
    const free = snapRect({ ...rect, x: 0.512, y: 1.733 }, { ...options, enabled: false });
    expect(free.rect).toMatchObject({ x: 0.512, y: 1.733 });
  });

  it('never leaves the room', () => {
    expect(snapRect({ ...rect, x: -5, y: 9 }, options).rect).toMatchObject({ x: 0, y: 2.5 });
  });
});

describe('editing history', () => {
  const start = (r: Room): RoomState => ({ room: r, past: [], future: [], selection: null });
  const rename = (name: string) => ({
    type: 'edit' as const,
    change: (r: Room) => ({ ...r, name }),
  });

  it('undoes and redoes', () => {
    let state = roomReducer(start(room({ name: 'A' })), rename('B'));
    state = roomReducer(state, rename('C'));
    state = roomReducer(state, { type: 'undo' });
    expect(state.room.name).toBe('B');
    state = roomReducer(state, { type: 'redo' });
    expect(state.room.name).toBe('C');
    state = roomReducer(roomReducer(state, { type: 'undo' }), rename('D'));
    expect(roomReducer(state, { type: 'redo' }).room.name).toBe('D');
  });

  it('treats a drag as one change', () => {
    let state = roomReducer(start(room()), { type: 'checkpoint' });
    for (const x of [1, 2, 3]) {
      const change = (r: Room) => ({ ...r, spot: { x, y: 0 } });
      state = roomReducer(state, { type: 'edit', change, keep: true });
    }
    expect(state.room.spot.x).toBe(3);
    expect(roomReducer(state, { type: 'undo' }).room.spot.x).toBe(room().spot.x);
  });

  it('turns an edited example into a room of your own', () => {
    const example = EXAMPLES[0]?.room ?? room();
    const state = roomReducer(start(example), rename('Mine'));
    expect(state.room.id).not.toBe(example.id);
    expect(roomReducer(state, { type: 'undo' }).room).toEqual({ ...example, id: state.room.id });
    expect(example.name).toBe('Student bedroom');
  });

  it('drops a selection that no longer exists', () => {
    let state = start(room({ furniture: [furniture()] }));
    state = roomReducer(state, { type: 'select', selection: { type: 'furniture', id: 'f1' } });
    state = roomReducer(state, { type: 'edit', change: (r) => ({ ...r, furniture: [] }) });
    expect(state.selection).toBeNull();
  });
});

describe('placement form', () => {
  it('recognises presets', () => {
    const setup = setupFor();
    expect(goalOf(setup)).toBe('avoid');
    expect(goalOf({ ...setup, aim: 'seek', hours: [{ from: 420, to: 660 }] })).toBe('morning');
    expect(goalOf({ ...setup, aim: 'seek', hours: [{ from: 420, to: 661 }] })).toBe('seek');
  });

  it('offers a desk first, and pieces added later', () => {
    const setup = setupFor();
    expect(pieceFor(room(), setup)).toBeUndefined();
    const bed = furniture({ id: 'bed', kind: 'bed' });
    expect(pieceFor(room({ furniture: [bed] }), setup)?.id).toBe('bed');
    const both = room({ furniture: [bed, furniture()] });
    expect(pieceFor(both, setup)?.id).toBe('f1');
    expect(pieceFor(both, { ...setup, itemId: 'bed' })?.id).toBe('bed');
  });

  it('asks for nothing until the form makes sense', () => {
    const r = room({ furniture: [furniture()] });
    const setup = setupFor();
    const view = { date: '2026-05-01', detail: 'quick' as const };
    expect(placementRequest(r, undefined, setup, view)).toBeNull();
    const backwards = { ...setup, hours: [{ from: 900, to: 600 }] };
    expect(placementRequest(r, r.furniture[0], backwards, view)).toBeNull();
    const whole = placementRequest(r, r.furniture[0], { ...setup, yearRound: true }, view);
    expect(whole?.dates).toHaveLength(4);
  });
});

describe('room files', () => {
  const now = new Date('2026-12-24T12:00:00Z');
  const withoutIds = (r: Room) =>
    JSON.parse(
      JSON.stringify(r, (key, value: unknown) =>
        key === 'id' || key === 'updatedAt' ? undefined : value,
      ),
    ) as unknown;

  it('brings back what was exported, with new ids', () => {
    const rooms = EXAMPLES.map((e) => e.room);
    const back = importRooms(exportRooms(rooms, now));
    expect(back.map(withoutIds)).toEqual(rooms.map(withoutIds));
    expect(back[0]?.id).not.toBe(rooms[0]?.id);
  });

  it('names files safely', () => {
    expect(exportName([room({ name: 'Café / Müller!' })], now)).toBe(
      'heliovyn-cafe-mu-ller-2026-12-24.json',
    );
    expect(exportName([room({ name: '东京' })], now)).toBe('heliovyn-room-2026-12-24.json');
  });

  const broken = (change: (file: Record<string, unknown>, r: Record<string, unknown>) => void) => {
    const file = JSON.parse(exportRooms([room({ furniture: [furniture()] })], now)) as {
      rooms: Record<string, unknown>[];
    } & Record<string, unknown>;
    change(file, file.rooms[0] ?? {});
    return JSON.stringify(file);
  };

  it.each([
    ['not JSON', 'hello', /not a Heliovyn/],
    ['another app', '{"app":"other"}', /not a Heliovyn/],
    ['a list', '[]', /not a Heliovyn/],
    ['no version', broken((f) => delete f['schemaVersion']), /which version/],
    ['a newer version', broken((f) => (f['schemaVersion'] = SCHEMA_VERSION + 1)), /newer/],
    ['no rooms', broken((f) => (f['rooms'] = [])), /no rooms/],
    ['a text width', broken((_, r) => (r['width'] = '4')), /Room 1 has an invalid “width”/],
    ['a missing location', broken((_, r) => delete r['place']), /location is missing/],
    [
      'an unknown zone',
      broken((_, r) => ((r['place'] as Record<string, unknown>)['timeZone'] = 'X/Y')),
      /time zone/,
    ],
    [
      'a bad latitude',
      broken((_, r) => ((r['place'] as Record<string, unknown>)['latitude'] = 91)),
      /latitude/,
    ],
    [
      'a bad wall',
      broken((_, r) => (r['windows'] = [{ wall: 'roof' }])),
      /windows 1 has an invalid “wall”/,
    ],
    ['too many windows', broken((_, r) => (r['windows'] = Array(99).fill({}))), /list of windows/],
    [
      'a bad rotation',
      broken((_, r) => (r['furniture'] = [{ ...furniture(), rotation: 45 }])),
      /rotation/,
    ],
    ['a huge file', ' '.repeat(2_000_001), /too large/],
  ])('rejects %s', (_, text, message) => {
    expect(() => importRooms(text)).toThrow(RoomFileError);
    expect(() => importRooms(text)).toThrow(message);
  });

  it('brings odd but readable values into range', () => {
    const text = broken((_, r) => {
      r['width'] = 500;
      r['name'] = `  ${'x'.repeat(200)}`;
      r['extra'] = { script: 'ignored' };
    });
    const [read] = importRooms(text);
    expect(read?.width).toBe(20);
    expect(read?.name).toHaveLength(60);
    expect(read).not.toHaveProperty('extra');
  });
});

describe('storage', () => {
  beforeEach(() => store.deleteEverything());

  it('starts empty, with default preferences', async () => {
    expect(await store.loadRooms()).toEqual([]);
    expect(await store.loadPreferences()).toEqual(store.DEFAULT_PREFERENCES);
  });

  it('keeps rooms after closing, newest first', async () => {
    await store.saveRooms([room({ id: 'old', updatedAt: 1 }), room({ id: 'new', updatedAt: 2 })]);
    await store.closeStore();
    expect((await store.loadRooms()).map((r) => r.id)).toEqual(['new', 'old']);
  });

  it('replaces a room that is saved again', async () => {
    await store.saveRooms([room({ name: 'Before' })]);
    await store.saveRooms([room({ name: 'After' })]);
    expect((await store.loadRooms()).map((r) => r.name)).toEqual(['After']);
  });

  it('deletes one room, then everything', async () => {
    await store.saveRooms([room({ id: 'a' }), room({ id: 'b' })]);
    await store.savePreferences({ units: 'imperial', lastRoom: 'a' });
    await store.deleteRoom('a');
    expect((await store.loadRooms()).map((r) => r.id)).toEqual(['b']);
    await store.deleteEverything();
    expect(await store.loadRooms()).toEqual([]);
    expect(await store.loadPreferences()).toEqual(store.DEFAULT_PREFERENCES);
  });

  it('leaves rooms from a newer version alone', async () => {
    await store.saveRooms([room({ id: 'a' })]);
    await store.closeStore();
    const { openDB } = await import('idb');
    const db = await openDB('heliovyn');
    await db.put('rooms', { schemaVersion: SCHEMA_VERSION + 1, id: 'future', room: {} });
    db.close();
    expect((await store.loadRooms()).map((r) => r.id)).toEqual(['a']);
    const again = await openDB('heliovyn');
    expect(await again.count('rooms')).toBe(2);
    again.close();
  });
});

describe('display helpers', () => {
  it('writes durations', () => {
    expect([0, 0.4, 1, 59.6, 60, 135].map(formatDuration)).toEqual([
      'none',
      'none',
      '1 min',
      '1 h',
      '1 h',
      '2 h 15 min',
    ]);
    expect(joinWords(['a', 'b', 'c'])).toBe('a, b and c');
    expect(joinWords([])).toBe('');
  });

  it('has a colour scale that only gets lighter', () => {
    const channel = (v: number) =>
      v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4;
    const light = Array.from({ length: 101 }, (_, i) => {
      const [r, g, b] = rampColor(i / 100);
      return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
    });
    light.slice(1).forEach((value, i) => {
      expect(value).toBeGreaterThanOrEqual(light[i] ?? 1);
    });
    expect(rampColor(5)).toEqual(RAMP.at(-1));
    expect(scaleTop(0)).toBe(60);
    expect(scaleTop(185)).toBe(240);
  });
});
