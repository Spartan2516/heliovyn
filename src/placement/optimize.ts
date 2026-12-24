import { beamLights, distanceToWall } from '../geometry/rays';
import {
  footprint,
  isInside,
  overlaps,
  WALLS,
  type Furniture,
  type Rect,
  type Room,
  type Rotation,
  type WallId,
} from '../rooms/model';
import { exposeGrid, type ExposureGrid, type Job, type Settings } from '../simulation/exposure';
import { beamsAt, sunSteps, type SunStep } from '../simulation/steps';
import type { IsoDate } from '../solar/time';
import { ExposureField } from './field';

export type Aim = 'avoid' | 'seek' | 'balance';

/** Clock times in minutes after midnight. */
export interface Hours {
  from: number;
  to: number;
}

export interface Goal {
  aim: Aim;
  hours: Hours[];
  /** Height at which sunlight is checked, in metres. */
  height: number;
}

export interface Rules {
  /** At least one side must touch a wall. */
  againstWall: boolean;
  /** Tall pieces may not stand in front of a window. */
  keepWindowsClear: boolean;
  /** The piece may be turned by 90 degrees. */
  mayTurn: boolean;
  /** Free space to keep around other furniture, in metres. */
  gap: number;
}

export interface Request {
  room: Room;
  /** The piece to place. It need not be in the room yet. */
  item: Furniture;
  goal: Goal;
  rules: Rules;
  /** Exposure is averaged over these dates. */
  dates: IsoDate[];
  settings: Settings;
}

export interface Placement {
  x: number;
  y: number;
  rotation: Rotation;
  /** 0 to 100, only comparable between positions in the same request. */
  score: number;
  /** Average direct sun over the footprint during the chosen hours, in minutes per day. */
  minutes: number;
  /** Walls the piece touches. */
  walls: WallId[];
  /** Fraction of the footprint in sun over the chosen hours of the first date. */
  timeline: { clock: number; share: number }[];
}

export interface Plan {
  best: Placement[];
  /** The same measurements for where the piece is now, or null if it is not in the room. */
  current: Placement | null;
  /** Why the current position breaks the rules, if it does. */
  currentIssue: string | null;
  /** Range of exposure over all allowed positions, in minutes per day. */
  range: { least: number; most: number };
  /** How many positions were allowed and compared. */
  compared: number;
  /** Minutes per day during the chosen hours when the sun is up. */
  sunUp: number;
  /** Direct sun during the chosen hours over the whole room, in minutes per day. */
  grid: ExposureGrid;
}

/** How much each part of the score counts. See docs/PLACEMENT.md. */
export const WEIGHTS = { sunlight: 0.9, wall: 0.07, nearby: 0.03 } as const;

const TOUCH = 0.02;
/** Depth of the strip in front of a window that tall furniture must leave free. */
const WINDOW_STRIP = 0.5;

export const inHours = (clock: number, hours: Hours[]) =>
  hours.some(({ from, to }) => clock >= from && clock < to);

/** How well an exposure meets the aim, from 0 to 1, relative to the most any position gets. */
export function sunlightFit(aim: Aim, minutes: number, most: number): number {
  const relative = most > 0 ? Math.min(1, minutes / most) : 0;
  if (aim === 'seek') return relative;
  if (aim === 'avoid') return 1 - relative;
  return 1 - Math.abs(2 * relative - 1);
}

export function touchedWalls(room: Room, rect: Rect): WallId[] {
  return WALLS.filter((wall) => {
    const near = Math.min(
      distanceToWall(room, wall, rect.x, rect.y),
      distanceToWall(room, wall, rect.x + rect.width, rect.y + rect.depth),
    );
    return near <= TOUCH;
  });
}

/** The strip in front of each window that is lower than the top of the furniture. */
export function windowStrips(room: Room, itemHeight: number): Rect[] {
  return room.windows
    .filter((w) => w.sill < itemHeight - 1e-6)
    .map((w) => {
      const strip = { width: w.width, depth: WINDOW_STRIP };
      if (w.wall === 'top') return { x: w.offset, y: 0, ...strip };
      if (w.wall === 'bottom') return { x: w.offset, y: room.depth - WINDOW_STRIP, ...strip };
      const side = { y: w.offset, width: WINDOW_STRIP, depth: w.width };
      return w.wall === 'left' ? { x: 0, ...side } : { x: room.width - WINDOW_STRIP, ...side };
    });
}

/** Explains why a position is not allowed, or returns null if it is. */
export function ruleBroken(request: Request, rect: Rect): string | null {
  const { room, item, rules } = request;
  if (!isInside(rect, room)) return 'it does not fit inside the room';
  if (rules.againstWall && touchedWalls(room, rect).length === 0) return 'it is not against a wall';
  const zone = room.zones.find((other) => overlaps(rect, other));
  if (zone) return `it overlaps “${zone.name}”`;
  const other = room.furniture.find(
    (f) => f.id !== item.id && overlaps(rect, footprint(f), rules.gap),
  );
  if (other) return `it is too close to “${other.name}”`;
  if (rules.keepWindowsClear && windowStrips(room, item.height).some((s) => overlaps(rect, s))) {
    return 'it stands in front of a window';
  }
  return null;
}

/** Turns the back of the piece towards the wall it stands against. */
function facing(room: Room, rect: Rect, wide: boolean): Rotation {
  const cx = rect.x + rect.width / 2;
  const cy = rect.y + rect.depth / 2;
  if (wide) return cy <= room.depth / 2 ? 0 : 180;
  return cx <= room.width / 2 ? 270 : 90;
}

const BACK: Record<Rotation, WallId> = { 0: 'top', 90: 'right', 180: 'bottom', 270: 'left' };

function wallFit(walls: WallId[], rotation: Rotation): number {
  if (walls.includes(BACK[rotation])) return 1;
  return walls.length ? 0.5 : 0;
}

/** Positions from 0 to the far side in even steps, always including the far side itself. */
function stops(space: number, step: number): number[] {
  const count = Math.max(0, Math.ceil(space / step - 1e-6));
  return Array.from({ length: count + 1 }, (_, i) => (i === count ? space : i * step));
}

function footprintTimeline(room: Room, rect: Rect, steps: SunStep[], height: number) {
  const across = 6;
  return steps.map((step) => {
    const beams = beamsAt(room, step, height);
    let lit = 0;
    if (beams.length) {
      for (let i = 0; i < across * across; i++) {
        const x = rect.x + (((i % across) + 0.5) / across) * rect.width;
        const y = rect.y + ((Math.floor(i / across) + 0.5) / across) * rect.depth;
        if (beams.some((beam) => beamLights(room, beam, x, y))) lit++;
      }
    }
    return { clock: step.clock, share: lit / (across * across) };
  });
}

/**
 * Compares every allowed position on a regular grid and returns up to three good ones that are
 * clearly apart. The result is the best of the sampled positions, not a proven optimum.
 */
export function* optimize(request: Request): Job<Plan> {
  const { room, item, goal, rules, dates, settings } = request;
  const days = dates.map((date) =>
    sunSteps(room, date, settings.step).filter((step) => inHours(step.clock, goal.hours)),
  );
  const steps = days.flat();
  const perDay = 1 / Math.max(1, dates.length);
  const exposure = exposeGrid(room, steps, goal.height, settings.cell);
  let grid;
  for (;;) {
    const next = exposure.next();
    if (next.done) {
      grid = next.value;
      break;
    }
    yield next.value * 0.8;
  }
  const field = new ExposureField(grid);

  const now = footprint(item);
  const inRoom = room.furniture.some((f) => f.id === item.id);
  const diagonal = Math.hypot(room.width, room.depth);
  interface Candidate {
    rect: Rect;
    rotation: Rotation;
    minutes: number;
  }
  const candidates: Candidate[] = [];
  const shapes = [{ width: now.width, depth: now.depth, turned: false }];
  if (rules.mayTurn && Math.abs(now.width - now.depth) > 1e-6) {
    shapes.push({ width: now.depth, depth: now.width, turned: true });
  }
  for (const [s, shape] of shapes.entries()) {
    const rows = stops(room.depth - shape.depth, settings.cell);
    const columns = stops(room.width - shape.width, settings.cell);
    if (room.depth < shape.depth || room.width < shape.width) continue;
    const upright = (item.rotation === 0 || item.rotation === 180) !== shape.turned;
    for (const [r, y] of rows.entries()) {
      for (const x of columns) {
        const rect = { x, y, width: shape.width, depth: shape.depth };
        if (ruleBroken(request, rect)) continue;
        candidates.push({
          rect,
          rotation: rules.mayTurn ? facing(room, rect, upright) : item.rotation,
          minutes: field.average(rect) * perDay,
        });
      }
      if (r % 16 === 15) yield 0.8 + (0.2 * (s + r / rows.length)) / shapes.length;
    }
  }

  let least = Infinity;
  let most = 0;
  for (const { minutes } of candidates) {
    least = Math.min(least, minutes);
    most = Math.max(most, minutes);
  }
  const scoreOf = ({ rect, rotation, minutes }: Candidate): number => {
    const moved = Math.hypot(rect.x - now.x, rect.y - now.y);
    return (
      100 *
      (WEIGHTS.sunlight * sunlightFit(goal.aim, minutes, most) +
        WEIGHTS.wall * wallFit(touchedWalls(room, rect), rotation) +
        WEIGHTS.nearby * (inRoom ? 1 - Math.min(1, moved / diagonal) : 0))
    );
  };
  const measure = (candidate: Candidate): Placement => ({
    x: candidate.rect.x,
    y: candidate.rect.y,
    rotation: candidate.rotation,
    score: scoreOf(candidate),
    minutes: candidate.minutes,
    walls: touchedWalls(room, candidate.rect),
    timeline: footprintTimeline(room, candidate.rect, days[0] ?? [], goal.height),
  });

  // Repeatedly take the best remaining position that differs clearly from those already taken.
  // Ties go to the position scanned first, so results never depend on chance.
  const scores = candidates.map(scoreOf);
  const apart = Math.max(0.6, Math.min(now.width, now.depth));
  const chosen: Candidate[] = [];
  const distinct = (a: Rect, b: Rect) => !overlaps(a, b);
  const shifted = (a: Rect, b: Rect) => centreDistance(a, b) >= apart;
  // Prefer places that do not overlap at all. A small room may only have room for shifted ones.
  for (const differs of [distinct, shifted]) {
    while (chosen.length < 3) {
      let best = -1;
      scores.forEach((score, i) => {
        const rect = candidates[i]?.rect;
        if (!rect || score <= (scores[best] ?? -Infinity) + 1e-9) return;
        if (chosen.every((c) => differs(c.rect, rect))) best = i;
      });
      const pick = candidates[best];
      if (!pick) break;
      chosen.push(pick);
    }
  }

  return {
    best: chosen.map(measure),
    current: inRoom
      ? measure({ rect: now, rotation: item.rotation, minutes: field.average(now) * perDay })
      : null,
    currentIssue: inRoom ? ruleBroken(request, now) : null,
    range: { least: candidates.length ? least : 0, most },
    compared: candidates.length,
    sunUp: steps.reduce((sum, step) => sum + step.minutes, 0) * perDay,
    grid: { ...grid, minutes: grid.minutes.map((minutes) => minutes * perDay) },
  };
}

function centreDistance(a: Rect, b: Rect): number {
  return Math.hypot(a.x + a.width / 2 - b.x - b.width / 2, a.y + a.depth / 2 - b.y - b.depth / 2);
}
