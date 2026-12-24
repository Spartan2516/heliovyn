export type Units = 'metric' | 'imperial';

const IMPERIAL_REGIONS = ['US', 'LR', 'MM'];

/** A sensible default from the browser's language. */
export const localUnits = (language = navigator.language): Units =>
  IMPERIAL_REGIONS.includes(language.split('-')[1] ?? '') ? 'imperial' : 'metric';

export const METRES_PER_FOOT = 0.3048;
export const METRES_PER_INCH = 0.0254;

export function round(value: number, places: number): number {
  const factor = 10 ** places;
  return Math.round(value * factor) / factor;
}

export const feetToMetres = (feet: number) => feet * METRES_PER_FOOT;
export const metresToFeet = (metres: number) => metres / METRES_PER_FOOT;

/** "3.45 m", or feet and inches to the nearest half inch, such as 11′ 4½″. */
export function formatLength(metres: number, units: Units): string {
  if (units === 'metric') return `${metres.toFixed(2)} m`;
  const halves = Math.round(Math.abs(metres) / (METRES_PER_INCH / 2));
  const feet = Math.floor(halves / 24);
  const inches = Math.floor((halves % 24) / 2);
  const half = halves % 2 ? '½' : '';
  const sign = metres < 0 && halves > 0 ? '-' : '';
  const inchText = `${inches || !half ? inches : ''}${half}″`;
  return feet ? `${sign}${feet}′ ${inchText}` : `${sign}${inchText}`;
}

const NUMBER = String.raw`(\d+(?:[.,]\d+)?|[.,]\d+)`;
const FEET = new RegExp(
  String.raw`^${NUMBER}\s*(?:'|′|ft|feet|foot)\s*(?:${NUMBER}?\s*(½|1/2)?\s*(?:"|″|''|in|inches|inch)?)?$`,
);
const PLAIN = new RegExp(
  String.raw`^${NUMBER}?\s*(½)?\s*(m|metres?|meters?|cm|mm|"|″|''|in|inches|inch)?$`,
);

const toNumber = (text: string | undefined) => (text ? Number(text.replace(',', '.')) : 0);

/**
 * Reads what people type for a length, in either system. A bare number is metres or feet
 * depending on the chosen units. Returns metres, or null if it is not a length.
 */
export function parseLength(text: string, units: Units): number | null {
  const input = text.trim().toLowerCase();
  if (!input) return null;
  const feet = FEET.exec(input);
  if (feet) {
    const inches = toNumber(feet[2]) + (feet[3] ? 0.5 : 0);
    return toNumber(feet[1]) * METRES_PER_FOOT + inches * METRES_PER_INCH;
  }
  const plain = PLAIN.exec(input);
  if (!plain || (!plain[1] && !plain[2])) return null;
  const value = toNumber(plain[1]) + (plain[2] ? 0.5 : 0);
  const unit = plain[3] ?? (units === 'metric' ? 'm' : 'ft');
  if (unit === 'cm') return value / 100;
  if (unit === 'mm') return value / 1000;
  if (unit.startsWith('m')) return value;
  if (unit === 'ft') return value * METRES_PER_FOOT;
  return value * METRES_PER_INCH;
}
