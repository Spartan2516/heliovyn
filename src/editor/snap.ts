import { overlaps, type Rect } from '../rooms/model';
import type { Units } from '../rooms/units';

export interface Guide {
  axis: 'x' | 'y';
  at: number;
}

export interface SnapOptions {
  room: { width: number; depth: number };
  others: Rect[];
  units: Units;
  /** How close an edge must be to catch, in metres. */
  reach: number;
  enabled: boolean;
}

/** 5 cm, or 2 inches. */
export const gridStep = (units: Units) => (units === 'metric' ? 0.05 : 0.0508);

export const snapToGrid = (value: number, units: Units) =>
  Math.round(value / gridStep(units)) * gridStep(units);

function snapAxis(start: number, size: number, lines: number[], reach: number) {
  let best: { start: number; at: number; distance: number } | null = null;
  for (const line of lines) {
    for (const edge of [0, size]) {
      const distance = Math.abs(start + edge - line);
      if (distance <= reach && (!best || distance < best.distance - 1e-9)) {
        best = { start: line - edge, at: line, distance };
      }
    }
  }
  return best;
}

/**
 * Moves a rectangle onto nearby walls and the edges of other pieces, or else onto the grid, and
 * keeps it inside the room.
 */
export function snapRect(rect: Rect, options: SnapOptions): { rect: Rect; guides: Guide[] } {
  const { room, others, units, reach, enabled } = options;
  const guides: Guide[] = [];
  let { x, y } = rect;
  if (enabled) {
    // Only line up with pieces that are close by, so distant ones do not get in the way.
    const near = others.filter((other) => overlaps(rect, other, 0.6));
    const alongX = snapAxis(
      x,
      rect.width,
      [0, room.width, ...near.flatMap((o) => [o.x, o.x + o.width])],
      reach,
    );
    const alongY = snapAxis(
      y,
      rect.depth,
      [0, room.depth, ...near.flatMap((o) => [o.y, o.y + o.depth])],
      reach,
    );
    x = alongX ? alongX.start : snapToGrid(x, units);
    y = alongY ? alongY.start : snapToGrid(y, units);
    if (alongX) guides.push({ axis: 'x', at: alongX.at });
    if (alongY) guides.push({ axis: 'y', at: alongY.at });
  }
  return {
    rect: {
      ...rect,
      x: Math.max(0, Math.min(room.width - rect.width, x)),
      y: Math.max(0, Math.min(room.depth - rect.depth, y)),
    },
    guides,
  };
}
