import type { ExposureGrid } from '../simulation/exposure';
import { rampColor } from './palette';

/** One pixel per cell, ready to be scaled up. */
export function heatImage(grid: ExposureGrid, top: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = grid.columns;
  canvas.height = grid.rows;
  const context = canvas.getContext('2d');
  if (!context) return canvas;
  const image = context.createImageData(grid.columns, grid.rows);
  grid.minutes.forEach((minutes, i) => {
    const [r, g, b] = rampColor(minutes / top);
    image.data.set([r, g, b, 255], i * 4);
  });
  context.putImageData(image, 0, 0);
  return canvas;
}

/** Sizes a canvas for the screen's pixel density and returns a context in CSS pixels. */
export function prepareCanvas(
  canvas: HTMLCanvasElement,
  width: number,
  height: number,
): CanvasRenderingContext2D | null {
  const ratio = Math.min(3, window.devicePixelRatio || 1);
  const w = Math.max(1, Math.round(width * ratio));
  const h = Math.max(1, Math.round(height * ratio));
  if (canvas.width !== w) canvas.width = w;
  if (canvas.height !== h) canvas.height = h;
  const context = canvas.getContext('2d');
  context?.setTransform(ratio, 0, 0, ratio, 0, 0);
  context?.clearRect(0, 0, width, height);
  return context;
}

export function minutesAt(
  grid: ExposureGrid,
  room: { width: number; depth: number },
  x: number,
  y: number,
): number {
  const column = Math.min(
    grid.columns - 1,
    Math.max(0, Math.floor((x / room.width) * grid.columns)),
  );
  const row = Math.min(grid.rows - 1, Math.max(0, Math.floor((y / room.depth) * grid.rows)));
  return grid.minutes[row * grid.columns + column] ?? 0;
}
