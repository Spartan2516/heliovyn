import { describe, expect, it } from 'vitest';
import { compassLetters, compassName, sunVector, wallBearing } from '../src/geometry/coords';
import {
  beamLights,
  beamOutline,
  beamThrough,
  clipToRect,
  polygonArea,
  rayLeavesThrough,
} from '../src/geometry/rays';
import { lightShaft } from '../src/geometry/surfaces';
import { WALLS } from '../src/rooms/model';
import { random, room, window } from './helpers';

describe('coordinates', () => {
  it('points at the top wall when the sun is where that wall faces', () => {
    const v = sunVector(180, 0, 180);
    expect(v.x).toBeCloseTo(0);
    expect(v.y).toBeCloseTo(-1);
  });

  it('puts west on the right of a room that faces south', () => {
    const v = sunVector(270, 30, 180);
    expect(v.x).toBeCloseTo(Math.cos(Math.PI / 6));
    expect(v.y).toBeCloseTo(0);
    expect(v.z).toBeCloseTo(0.5);
  });

  it('gives unit vectors and only depends on the angle between sun and room', () => {
    for (const bearing of [0, 45, 200, 359]) {
      const v = sunVector(bearing + 30, 40, bearing);
      const w = sunVector(30, 40, 0);
      expect(Math.hypot(v.x, v.y, v.z)).toBeCloseTo(1);
      expect(v.x).toBeCloseTo(w.x);
      expect(v.y).toBeCloseTo(w.y);
    }
  });

  it('names walls and directions', () => {
    expect(WALLS.map((wall) => wallBearing(wall, 270))).toEqual([270, 0, 90, 180]);
    expect(compassName(359)).toBe('north');
    expect(compassName(-45)).toBe('north-west');
    expect(compassLetters(135)).toBe('SE');
  });
});

describe('rays through windows', () => {
  // The sun is straight ahead at 45 degrees, so light falls as far in as it drops.
  const sun = sunVector(180, 45, 180);

  it('lights the floor exactly one to two metres in from a window one to two metres up', () => {
    const lit = (x: number, y: number) => rayLeavesThrough(room(), window(), { x, y, z: 0 }, sun);
    expect(lit(2, 1.5)).toBe(true);
    expect(lit(2, 0.95)).toBe(false);
    expect(lit(2, 2.05)).toBe(false);
    expect(lit(0.95, 1.5)).toBe(false);
    expect(lit(3.05, 1.5)).toBe(false);
  });

  it('moves the patch closer to the window at a greater height', () => {
    const beam = beamThrough(room(), window(), sun, 45, 0.5);
    expect(beam?.nearest).toBeCloseTo(0.5);
    expect(beam?.farthest).toBeCloseTo(1.5);
  });

  it('has the right patch area', () => {
    const beam = beamThrough(room(), window(), sun, 45, 0);
    expect(beam && polygonArea(beamOutline(room(), beam))).toBeCloseTo(2);
  });

  it('blocks a sun that is behind the wall, below the horizon or below the skyline', () => {
    const from = { x: 2, y: 1.5, z: 0 };
    expect(rayLeavesThrough(room(), window(), from, sunVector(0, 45, 180))).toBe(false);
    expect(rayLeavesThrough(room(), window(), from, sunVector(180, -5, 180))).toBe(false);
    expect(rayLeavesThrough(room(), window({ skyline: 50 }), from, sun)).toBe(false);
    expect(beamThrough(room(), window({ skyline: 50 }), sun, 45, 0)).toBeNull();
    expect(beamThrough(room(), window({ skyline: 40 }), sun, 45, 0)).not.toBeNull();
  });

  it('lets less light through a thick wall', () => {
    const thick = room({ wallThickness: 0.3 });
    const beam = beamThrough(thick, window(), sun, 45, 0);
    expect(beam?.nearest).toBeCloseTo(1);
    expect(beam?.farthest).toBeCloseTo(1.7);
    // With a high enough sun, the top of the opening shades all of it.
    expect(beamThrough(thick, window(), sunVector(180, 80, 180), 80, 0)).toBeNull();
  });

  it('agrees between the full ray test, the fast beam test and the drawn outline', () => {
    const next = random(7);
    let lit = 0;
    let disagreements = 0;
    for (let i = 0; i < 60_000; i++) {
      const r = room({
        width: 2 + next() * 6,
        depth: 2 + next() * 6,
        wallThickness: next() * 0.5,
        bearing: next() * 360,
      });
      const wall = WALLS[Math.floor(next() * 4)] ?? 'top';
      const w = window({
        wall,
        offset: next() * 1.2,
        width: 0.4 + next() * 1.4,
        height: 0.4 + next(),
        sill: next(),
        skyline: next() * 10,
      });
      const elevation = 1 + next() * 60;
      const toSun = sunVector(next() * 360, elevation, r.bearing);
      const from = { x: next() * r.width, y: next() * r.depth, z: next() * 1.5 };
      const beam = beamThrough(r, w, toSun, elevation, from.z);
      const fast = beam !== null && beamLights(r, beam, from.x, from.y);
      if (fast !== rayLeavesThrough(r, w, from, toSun)) disagreements++;
      if (!fast || !beam) continue;
      lit++;
      // A lit point splits its outline into triangles that add up to the whole.
      const outline = beamOutline(r, beam);
      const parts = outline.reduce(
        (sum, p, k) =>
          sum + polygonArea([p, outline[(k + 1) % outline.length] ?? p, { x: from.x, y: from.y }]),
        0,
      );
      expect(parts).toBeCloseTo(polygonArea(outline), 6);
    }
    expect(disagreements).toBe(0);
    expect(lit).toBeGreaterThan(500);
  });

  it('gives the same light when the room and the sun turn together', () => {
    const a = beamThrough(room(), window(), sunVector(150, 30, 180), 30, 0.7);
    const b = beamThrough(room({ bearing: 90 }), window(), sunVector(60, 30, 90), 30, 0.7);
    expect(a?.slope).toBeCloseTo(b?.slope ?? NaN);
    expect(a?.farthest).toBeCloseTo(b?.farthest ?? NaN);
  });
});

describe('clipping', () => {
  it('keeps what is inside', () => {
    const square = [
      { x: -1, y: -1 },
      { x: 1, y: -1 },
      { x: 1, y: 1 },
      { x: -1, y: 1 },
    ];
    expect(polygonArea(clipToRect(square, 4, 3))).toBeCloseTo(1);
    expect(
      clipToRect(
        square.map((p) => ({ x: p.x + 9, y: p.y })),
        4,
        3,
      ),
    ).toEqual([]);
  });
});

describe('light on floor and walls', () => {
  it('conserves the light that enters', () => {
    // Area seen from the sun must be the same at the window and summed over where it lands.
    const next = random(11);
    let checked = 0;
    for (let i = 0; i < 300; i++) {
      const r = room({ wallThickness: next() * 0.3 });
      const w = window({ wall: WALLS[i % 4] ?? 'top', offset: 0.6, width: 1.5 });
      const elevation = 3 + next() * 70;
      const sun = sunVector(next() * 360, elevation, 180);
      const shaft = lightShaft(r, w, sun, elevation);
      if (!shaft) continue;
      checked++;
      const facing = (surface: string) =>
        surface === 'floor'
          ? sun.z
          : Math.abs(surface === 'top' || surface === 'bottom' ? sun.y : sun.x);
      const flat = (surface: string, points: { x: number; y: number; z: number }[]) =>
        polygonArea(
          points.map((p) =>
            surface === 'floor'
              ? p
              : { x: surface === 'top' || surface === 'bottom' ? p.x : p.y, y: p.z },
          ),
        ) * facing(surface);
      const landed = shaft.patches.reduce((sum, p) => sum + flat(p.surface, p.outline), 0);
      expect(landed).toBeCloseTo(flat(w.wall, shaft.opening), 6);
    }
    expect(checked).toBeGreaterThan(80);
  });

  it('is empty without a sun in view', () => {
    expect(lightShaft(room(), window(), sunVector(0, 30, 180), 30)).toBeNull();
  });
});
