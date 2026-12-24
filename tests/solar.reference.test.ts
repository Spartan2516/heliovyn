import { describe, expect, it } from 'vitest';
import { sunPosition } from '../src/solar/position';
import reference from './fixtures/solar-reference.json';

const RAD = Math.PI / 180;
const angleBetween = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180);

describe('solar position against NREL SPA (pvlib)', () => {
  const rows = reference.rows as [number, number, number, number, number, number][];

  it('has reference points across both hemispheres and a century', () => {
    expect(rows).toHaveLength(1200);
    expect(new Set(rows.map((r) => r[1])).size).toBe(10);
  });

  it('stays within 0.01 degrees everywhere', () => {
    let azimuthError = 0;
    let geometricError = 0;
    let apparentError = 0;
    for (const [seconds, latitude, longitude, azimuth, elevation, apparent] of rows) {
      const sun = sunPosition(seconds * 1000, latitude, longitude);
      // Scaled to the angle on the sky, since azimuth is undefined straight overhead.
      azimuthError = Math.max(
        azimuthError,
        angleBetween(sun.azimuth, azimuth) * Math.cos(elevation * RAD),
      );
      geometricError = Math.max(geometricError, Math.abs(sun.geometricElevation - elevation));
      if (elevation > -0.8) {
        apparentError = Math.max(apparentError, Math.abs(sun.elevation - apparent));
      }
    }
    expect(azimuthError).toBeLessThan(0.01);
    expect(geometricError).toBeLessThan(0.01);
    expect(apparentError).toBeLessThan(0.01);
  });

  it('matches the worked example published with the NREL algorithm', () => {
    // Reda and Andreas (2008), table A5.1: Golden, Colorado, 17 October 2003, 12:30:30 UTC-7.
    const sun = sunPosition(Date.UTC(2003, 9, 17, 19, 30, 30), 39.742476, -105.1786);
    expect(90 - sun.elevation).toBeCloseTo(50.11162, 1);
    expect(Math.abs(90 - sun.elevation - 50.11162)).toBeLessThan(0.02);
    expect(Math.abs(sun.azimuth - 194.34024)).toBeLessThan(0.02);
  });
});
