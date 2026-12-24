/**
 * The exposure scale runs from cool shade to bright sun and gets steadily lighter, so it still
 * reads correctly in greyscale and with colour-vision deficiencies.
 */
export const RAMP: readonly [number, number, number][] = [
  [74, 82, 99],
  [112, 109, 112],
  [158, 137, 104],
  [206, 164, 78],
  [242, 193, 60],
  [255, 230, 140],
];

export function rampColor(t: number): [number, number, number] {
  const position = Math.max(0, Math.min(1, t)) * (RAMP.length - 1);
  const index = Math.min(RAMP.length - 2, Math.floor(position));
  const a = RAMP[index] ?? [0, 0, 0];
  const b = RAMP[index + 1] ?? a;
  const f = position - index;
  return [
    Math.round(a[0] + (b[0] - a[0]) * f),
    Math.round(a[1] + (b[1] - a[1]) * f),
    Math.round(a[2] + (b[2] - a[2]) * f),
  ];
}

export const rgb = ([r, g, b]: [number, number, number]) => `rgb(${r} ${g} ${b})`;

/** Rounds the largest exposure up to a whole number of hours for the end of the scale. */
export const scaleTop = (mostMinutes: number) => Math.max(60, Math.ceil(mostMinutes / 60) * 60);

export const COLORS = {
  ink: '#2b2a27',
  wall: '#3b3935',
  floor: '#ded8cb',
  floorNight: '#7d828c',
  sun: '#ffd25e',
  gold: '#e0a013',
  first: '#1f66a3',
  second: '#b4610b',
} as const;
