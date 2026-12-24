import { describe, expect, it } from 'vitest';
import { CITIES, city } from '../src/solar/cities';
import { seasonsOf, sunAt, sunDay } from '../src/solar/day';
import {
  addDays,
  elapsedAt,
  isIsoDate,
  isTimeZone,
  localDay,
  localToUtc,
  todayIn,
  wallClock,
  zoneOffset,
} from '../src/solar/time';

const utc = (text: string) => Date.parse(text);

describe('time zones', () => {
  it('knows offsets, including those that are not whole hours', () => {
    expect(zoneOffset(utc('2026-01-15T12:00Z'), 'America/New_York')).toBe(-300);
    expect(zoneOffset(utc('2026-07-15T12:00Z'), 'America/New_York')).toBe(-240);
    expect(zoneOffset(utc('2026-07-15T12:00Z'), 'Asia/Kathmandu')).toBe(345);
  });

  it('converts local time to universal time either side of a change', () => {
    expect(localToUtc('2026-03-07', 720, 'America/New_York')).toBe(utc('2026-03-07T17:00Z'));
    expect(localToUtc('2026-03-09', 720, 'America/New_York')).toBe(utc('2026-03-09T16:00Z'));
    expect(localToUtc('2026-06-01', 0, 'Pacific/Auckland')).toBe(utc('2026-05-31T12:00Z'));
  });

  it('moves a skipped time forward and takes the first of a repeated time', () => {
    // 2:30 does not exist on 8 March, and 1:30 happens twice on 1 November.
    expect(localToUtc('2026-03-08', 150, 'America/New_York')).toBe(utc('2026-03-08T07:30Z'));
    expect(localToUtc('2026-11-01', 90, 'America/New_York')).toBe(utc('2026-11-01T05:30Z'));
  });

  it('gives short and long days their real length', () => {
    const spring = localDay('2026-03-08', 'America/New_York');
    expect(spring.lengthMinutes).toBe(1380);
    expect(spring.change).toEqual({ at: 120, by: 60 });
    expect(wallClock(spring, 119)).toBe(119);
    expect(wallClock(spring, 120)).toBe(180);
    expect(elapsedAt(spring, 720)).toBe(660);

    const fall = localDay('2026-11-01', 'America/New_York');
    expect(fall.lengthMinutes).toBe(1500);
    expect(fall.change).toEqual({ at: 120, by: -60 });
    expect(wallClock(fall, 130)).toBe(70);

    expect(localDay('2026-06-01', 'America/New_York').change).toBeNull();
    // Lord Howe Island changes by half an hour.
    expect(localDay('2026-10-04', 'Australia/Lord_Howe').lengthMinutes).toBe(1410);
  });

  it('checks dates and zones', () => {
    expect(isIsoDate('2028-02-29')).toBe(true);
    for (const bad of ['2026-02-29', '1999-12-31', '2026-1-1', 'today', 5, null]) {
      expect(isIsoDate(bad)).toBe(false);
    }
    expect(isTimeZone('Europe/Paris')).toBe(true);
    expect(isTimeZone('Mars/Olympus')).toBe(false);
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(todayIn('Asia/Tokyo', utc('2026-12-24T16:00Z'))).toBe('2026-12-25');
  });

  it('has a valid zone and coordinates for every city', () => {
    for (const place of CITIES) {
      expect(isTimeZone(place.timeZone), place.name).toBe(true);
      const { noon } = sunDay(localDay('2026-04-15', place.timeZone), place);
      // Solar noon falls near clock noon only if longitude and zone belong together.
      expect(Math.abs(noon - 765), place.name).toBeLessThan(110);
    }
  });
});

describe('sun through the day', () => {
  const day = (name: string, date: string) => {
    const place = city(name);
    return sunDay(localDay(date, place.timeZone), place);
  };

  it('finds sunrise and sunset to the minute', () => {
    // US Naval Observatory, Boston, 21 June 2026: 5:07 and 20:25 daylight time.
    const boston = day('Boston', '2026-06-21');
    expect(Math.abs((boston.sunrise ?? 0) - 307)).toBeLessThanOrEqual(1.5);
    expect(Math.abs((boston.sunset ?? 0) - 1225)).toBeLessThanOrEqual(1.5);
  });

  it('has the sun due south at noon in the north, and due north in the south', () => {
    for (const [name, azimuth] of [
      ['London', 180],
      ['Sydney', 0],
    ] as const) {
      const place = city(name);
      const local = localDay('2026-10-10', place.timeZone);
      const sun = sunAt(local, place, sunDay(local, place).noon);
      expect(Math.abs(((sun.azimuth - azimuth + 540) % 360) - 180)).toBeLessThan(0.3);
    }
  });

  it('handles midnight sun and polar night', () => {
    const summer = day('Tromsø', '2026-06-21');
    expect(summer).toMatchObject({ kind: 'midnight-sun', sunrise: null, sunset: null });
    expect(summer.daylight).toBe(1440);
    const winter = day('Tromsø', '2026-12-21');
    expect(winter).toMatchObject({ kind: 'polar-night', daylight: 0 });
    expect(winter.noonElevation).toBeLessThan(0);
  });

  it('works at the poles', () => {
    const pole = { name: 'Pole', latitude: 90, longitude: 0, timeZone: 'UTC' };
    const result = sunDay(localDay('2026-06-21', 'UTC'), pole);
    expect(result.kind).toBe('midnight-sun');
    expect(result.noonElevation).toBeCloseTo(23.44, 1);
  });

  it('has about twelve hours of daylight at the equinox and longer summers', () => {
    expect(day('New York', '2026-03-20').daylight / 60).toBeCloseTo(12.1, 0);
    expect(day('New York', '2026-06-21').daylight).toBeGreaterThan(
      day('New York', '2026-12-21').daylight + 300,
    );
  });

  it('swaps the seasons south of the equator', () => {
    expect(seasonsOf(2026, 40).map((s) => s.id)).toEqual(['spring', 'summer', 'fall', 'winter']);
    expect(seasonsOf(2026, 40)[1]?.date).toBe('2026-06-21');
    expect(seasonsOf(2026, -34)[1]).toMatchObject({ id: 'summer', date: '2026-12-21' });
  });
});
