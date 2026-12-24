/**
 * Solar position from the low-precision algorithm in Jean Meeus, "Astronomical Algorithms",
 * 2nd ed., chapters 12, 22 and 25 (the same equations behind the NOAA Solar Calculator).
 * Accuracy is checked against the NREL SPA reference in tests/solar.reference.test.ts.
 */

const RAD = Math.PI / 180;
const MS_PER_DAY = 86_400_000;
/** Julian date of the Unix epoch, 1970-01-01T00:00Z. */
const JD_UNIX_EPOCH = 2_440_587.5;
const JD_J2000 = 2_451_545;
/** Terrestrial time minus universal time in the 2020s, in days (about 69 seconds). */
const DELTA_T_DAYS = 69 / 86_400;

export interface SunPosition {
  /** Degrees clockwise from true north, 0 to 360. */
  azimuth: number;
  /** Degrees above the horizon of the sun's centre, including standard refraction. */
  elevation: number;
  /** Degrees above the horizon without atmospheric refraction. */
  geometricElevation: number;
}

export function wrapDegrees(degrees: number): number {
  const wrapped = degrees % 360;
  return wrapped < 0 ? wrapped + 360 : wrapped;
}

/**
 * Atmospheric refraction in degrees for a geometric elevation, at 1010 hPa and 10 °C
 * (Sæmundsson's formula, as used by NREL SPA). Below the horizon the formula is not meaningful,
 * so it fades out where the sun's disc can no longer be seen.
 */
export function refraction(geometricElevation: number): number {
  if (geometricElevation < -0.8333) return 0;
  return 1.02 / (60 * Math.tan((geometricElevation + 10.3 / (geometricElevation + 5.11)) * RAD));
}

export function sunPosition(utcMs: number, latitude: number, longitude: number): SunPosition {
  const jd = utcMs / MS_PER_DAY + JD_UNIX_EPOCH;
  const T = (jd + DELTA_T_DAYS - JD_J2000) / 36_525;

  // Geometric mean longitude and anomaly of the sun, and the equation of centre.
  const L0 = 280.46646 + T * (36_000.76983 + T * 0.0003032);
  const M = (357.52911 + T * (35_999.05029 - T * 0.0001537)) * RAD;
  const C =
    (1.914602 - T * (0.004817 + T * 0.000014)) * Math.sin(M) +
    (0.019993 - T * 0.000101) * Math.sin(2 * M) +
    0.000289 * Math.sin(3 * M);

  // Apparent longitude: corrected for nutation and aberration.
  const omega = (125.04 - 1934.136 * T) * RAD;
  const lambda = (L0 + C - 0.00569 - 0.00478 * Math.sin(omega)) * RAD;

  // Obliquity of the ecliptic, corrected for nutation.
  const meanObliquity = 23.4392911 - T * (0.0130041667 + T * (0.0000001639 - T * 0.0000005036));
  const epsilon = (meanObliquity + 0.00256 * Math.cos(omega)) * RAD;

  const declination = Math.asin(Math.sin(epsilon) * Math.sin(lambda));
  const rightAscension = Math.atan2(Math.cos(epsilon) * Math.sin(lambda), Math.cos(lambda));

  // Apparent sidereal time at Greenwich uses universal time, not terrestrial time.
  const d = jd - JD_J2000;
  const Tu = d / 36_525;
  const siderealTime =
    280.46061837 +
    360.98564736629 * d +
    Tu * Tu * 0.000387933 -
    0.00478 * Math.sin(omega) * Math.cos(epsilon);
  const hourAngle = wrapDegrees(siderealTime + longitude) * RAD - rightAscension;

  const phi = latitude * RAD;
  const sinElevation =
    Math.sin(phi) * Math.sin(declination) +
    Math.cos(phi) * Math.cos(declination) * Math.cos(hourAngle);
  // Parallax lowers the sun by at most 0.0024 degrees.
  const elevationAstronomical = Math.asin(Math.max(-1, Math.min(1, sinElevation)));
  const geometricElevation =
    elevationAstronomical / RAD - 0.00244 * Math.cos(elevationAstronomical);

  const azimuth = wrapDegrees(
    Math.atan2(
      Math.sin(hourAngle),
      Math.cos(hourAngle) * Math.sin(phi) - Math.tan(declination) * Math.cos(phi),
    ) /
      RAD +
      180,
  );
  return {
    azimuth,
    elevation: geometricElevation + refraction(geometricElevation),
    geometricElevation,
  };
}
