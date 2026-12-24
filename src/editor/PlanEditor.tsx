import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from 'react';
import { useStudio, type Selection } from '../app/state';
import { compassName, wallBearing } from '../geometry/coords';
import { beamOutline, distanceToWall, type Beam } from '../geometry/rays';
import {
  LIMITS,
  WALLS,
  clamp,
  footprint,
  wallLength,
  type Furniture,
  type Rect,
  type Room,
  type RoomWindow,
  type WallId,
  type Zone,
} from '../rooms/model';
import { formatLength } from '../rooms/units';
import type { Placement } from '../placement/optimize';
import type { ExposureGrid } from '../simulation/exposure';
import { sunAt } from '../solar/day';
import type { SunPosition } from '../solar/position';
import type { LocalDay } from '../solar/time';
import { formatDuration } from '../ui/format';
import { IconButton } from '../ui/controls';
import { useSize } from '../ui/useSize';
import { heatImage, minutesAt, prepareCanvas } from '../viz/heat';
import { COLORS } from '../viz/palette';
import { windowBox } from '../viz/shapes';
import { FurnitureGlyph } from './FurnitureGlyph';
import { gridStep, snapRect, snapToGrid, type Guide } from './snap';

export interface PlanEditorProps {
  day: LocalDay;
  sun: SunPosition;
  beams: Beam[];
  /** When given, the floor shows total exposure instead of the light at one moment. */
  heat: { grid: ExposureGrid; top: number } | null;
  /** Direct sun at the checked spot, or null to leave the spot off the plan. */
  spotMinutes: number | null;
  placements?: { list: Placement[]; item: Furniture; active: number; pick: (i: number) => void };
  toolbar?: ReactNode;
}

type Drag =
  | { mode: 'pan'; x: number; y: number; from: { x: number; y: number } }
  | { mode: 'pinch'; distance: number; zoom: number }
  | {
      mode: 'move' | 'resize' | 'resize-start';
      target: NonNullable<Selection> | { type: 'spot' };
      x: number;
      y: number;
      /** Pointer position relative to the item's corner, in metres. */
      grab: { x: number; y: number };
      started: boolean;
    };

export function PlanEditor(props: PlanEditorProps) {
  const { day, sun, beams, heat, spotMinutes, placements, toolbar } = props;
  const { room, selection, dispatch, edit, units } = useStudio();
  const box = useRef<HTMLDivElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const drag = useRef<Drag | null>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const size = useSize(box);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [snapping, setSnapping] = useState(true);
  const [guides, setGuides] = useState<Guide[]>([]);
  const [hover, setHover] = useState<{ x: number; y: number } | null>(null);

  // Leave space around the walls for the path of the sun and the compass letters.
  const ring = size.width < 520 ? 34 : 44;
  const margin = 2 * (ring + 30);
  const fit = Math.max(
    8,
    Math.min(
      (size.width - margin) / (room.width + 2 * room.wallThickness),
      (size.height - margin) / (room.depth + 2 * room.wallThickness),
    ),
  );
  const scale = fit * zoom;
  const left = size.width / 2 + pan.x - (room.width * scale) / 2;
  const top = size.height / 2 + pan.y - (room.depth * scale) / 2;
  const wall = Math.max(5, room.wallThickness * scale);
  const px = (x: number) => left + x * scale;
  const py = (y: number) => top + y * scale;

  const resetView = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  /** Zooms while keeping the given point of the screen still. */
  const zoomBy = useCallback(
    (factor: number, at?: { x: number; y: number }) => {
      const next = clamp(zoom * factor, 0.5, 6);
      const ratio = next / zoom;
      const focus = at ? { x: at.x - size.width / 2, y: at.y - size.height / 2 } : { x: 0, y: 0 };
      setZoom(next);
      setPan({
        x: focus.x - (focus.x - pan.x) * ratio,
        y: focus.y - (focus.y - pan.y) * ratio,
      });
    },
    [zoom, pan, size],
  );

  const local = (event: { clientX: number; clientY: number }) => {
    const bounds = svg.current?.getBoundingClientRect();
    return { x: event.clientX - (bounds?.left ?? 0), y: event.clientY - (bounds?.top ?? 0) };
  };
  const toRoom = (point: { x: number; y: number }) => ({
    x: (point.x - left) / scale,
    y: (point.y - top) / scale,
  });

  // React attaches wheel listeners as passive, which would not stop the page from scrolling.
  useEffect(() => {
    const element = svg.current;
    if (!element) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const bounds = element.getBoundingClientRect();
      zoomBy(Math.exp(-event.deltaY * 0.0015), {
        x: event.clientX - bounds.left,
        y: event.clientY - bounds.top,
      });
    };
    element.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      element.removeEventListener('wheel', onWheel);
    };
  }, [zoomBy]);

  // The floor and the light on it are painted on a canvas beneath the interactive drawing.
  const outlines = useMemo(
    () =>
      beams.map((beam) => ({
        patch: beamOutline(room, beam),
        overhead: beamOutline(room, { ...beam, nearest: 0, farthest: beam.nearest }),
      })),
    [beams, room],
  );
  const image = useMemo(() => (heat ? heatImage(heat.grid, heat.top) : null), [heat]);
  const isDay = sun.elevation > 0;
  useEffect(() => {
    if (!canvas.current) return;
    const context = prepareCanvas(canvas.current, size.width, size.height);
    if (!context) return;
    const width = room.width * scale;
    const depth = room.depth * scale;
    context.save();
    context.beginPath();
    context.rect(left, top, width, depth);
    context.clip();
    if (image) {
      context.imageSmoothingEnabled = true;
      context.imageSmoothingQuality = 'high';
      context.drawImage(image, left, top, width, depth);
    } else {
      context.fillStyle = isDay ? COLORS.floor : COLORS.floorNight;
      context.fillRect(left, top, width, depth);
      const trace = (points: { x: number; y: number }[]) => {
        context.beginPath();
        points.forEach((p) => {
          context.lineTo(left + p.x * scale, top + p.y * scale);
        });
        context.closePath();
      };
      context.fillStyle = 'rgb(255 222 130 / .32)';
      for (const { overhead } of outlines) {
        trace(overhead);
        context.fill();
      }
      context.fillStyle = COLORS.sun;
      for (const { patch } of outlines) {
        trace(patch);
        context.fill();
      }
    }
    context.restore();
  }, [size, left, top, scale, room.width, room.depth, image, outlines, isDay]);

  // ---- Editing -------------------------------------------------------------------------------

  const obstacles = (except: string): Rect[] => [
    ...room.furniture.filter((f) => f.id !== except).map(footprint),
    ...room.zones.filter((z) => z.id !== except),
  ];
  const snapOptions = (id: string, enabled: boolean) => ({
    room,
    others: obstacles(id),
    units,
    reach: 9 / scale,
    enabled,
  });

  const moveWindow = (
    w: RoomWindow,
    at: { x: number; y: number },
    along: number,
    snap: boolean,
  ) => {
    const wallId = WALLS.reduce(
      (best: WallId, candidate) =>
        distanceToWall(room, candidate, at.x, at.y) < distanceToWall(room, best, at.x, at.y) - 0.15
          ? candidate
          : best,
      w.wall,
    );
    const position = wallId === 'top' || wallId === 'bottom' ? at.x : at.y;
    const length = wallLength(room, wallId);
    const width = Math.min(w.width, length);
    let offset = position - (wallId === w.wall ? along : width / 2);
    if (snap) {
      const middle = (length - width) / 2;
      offset = Math.abs(offset - middle) < 9 / scale ? middle : snapToGrid(offset, units);
    }
    return { ...w, wall: wallId, width, offset: clamp(offset, 0, length - width) };
  };

  const resizeRect = (rect: Rect, at: { x: number; y: number }, id: string, snap: boolean) => {
    const catches = (value: number, edges: number[], most: number) => {
      const edge = edges.find((e) => Math.abs(e - value) < 9 / scale);
      return clamp(snap ? (edge ?? snapToGrid(value, units)) : value, 0, most);
    };
    const others = obstacles(id);
    const right = catches(at.x, [room.width, ...others.map((o) => o.x)], room.width);
    const bottom = catches(at.y, [room.depth, ...others.map((o) => o.y)], room.depth);
    const least = LIMITS.furnitureSide[0];
    return { width: Math.max(least, right - rect.x), depth: Math.max(least, bottom - rect.y) };
  };

  const applyDrag = (
    current: Exclude<Drag, { mode: 'pan' | 'pinch' }>,
    at: { x: number; y: number },
    snap: boolean,
  ) => {
    const { target, mode, grab } = current;
    if (target.type === 'spot') {
      edit((r) => ({ ...r, spot: { x: at.x - grab.x, y: at.y - grab.y } }), true);
      return;
    }
    const { id } = target;
    if (target.type === 'window') {
      edit(
        (r) => ({
          ...r,
          windows: r.windows.map((w) => {
            if (w.id !== id) return w;
            const along = w.wall === 'top' || w.wall === 'bottom';
            if (mode === 'move') return moveWindow(w, at, along ? grab.x : grab.y, snap);
            const pointer = clamp(along ? at.x : at.y, 0, wallLength(r, w.wall));
            const edge = snap ? snapToGrid(pointer, units) : pointer;
            const end = w.offset + w.width;
            if (mode === 'resize') return { ...w, width: Math.max(0.2, edge - w.offset) };
            const offset = Math.min(edge, end - 0.2);
            return { ...w, offset, width: end - offset };
          }),
        }),
        true,
      );
      return;
    }
    const list: (Furniture | Zone)[] = target.type === 'furniture' ? room.furniture : room.zones;
    const item = list.find((entry) => entry.id === id);
    if (!item) return;
    const rect = 'rotation' in item ? footprint(item) : item;
    let change: Partial<Rect>;
    if (mode === 'move') {
      const snapped = snapRect(
        { ...rect, x: at.x - grab.x, y: at.y - grab.y },
        snapOptions(id, snap),
      );
      setGuides(snapped.guides);
      change = { x: snapped.rect.x, y: snapped.rect.y };
    } else {
      const next = resizeRect(rect, at, id, snap);
      const turned = 'rotation' in item && item.rotation % 180 !== 0;
      change = turned ? { width: next.depth, depth: next.width } : next;
    }
    const update = <T extends { id: string }>(items: T[]) =>
      items.map((entry) => (entry.id === id ? { ...entry, ...change } : entry));
    edit(
      (r) =>
        target.type === 'furniture'
          ? { ...r, furniture: update(r.furniture) }
          : { ...r, zones: update(r.zones) },
      true,
    );
  };

  const grabItem = (
    event: PointerEvent,
    target: NonNullable<Selection> | { type: 'spot' },
    corner: { x: number; y: number },
    mode: 'move' | 'resize' | 'resize-start' = 'move',
  ) => {
    // A handle sits on top of its item, so the first of the two to be called wins.
    if (event.button !== 0 || drag.current) return;
    const point = local(event);
    const at = toRoom(point);
    drag.current = {
      mode,
      target,
      ...point,
      grab: { x: at.x - corner.x, y: at.y - corner.y },
      started: false,
    };
    if (target.type !== 'spot') dispatch({ type: 'select', selection: target });
  };

  const onPointerDown = (event: PointerEvent<SVGSVGElement>) => {
    // Items call grabItem first, because their events reach this handler by bubbling.
    const point = local(event);
    pointers.current.set(event.pointerId, point);
    event.currentTarget.setPointerCapture(event.pointerId);
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      if (a && b) {
        drag.current = { mode: 'pinch', distance: Math.hypot(a.x - b.x, a.y - b.y), zoom };
      }
      return;
    }
    drag.current ??= { mode: 'pan', ...point, from: pan };
  };

  const onPointerMove = (event: PointerEvent<SVGSVGElement>) => {
    const point = local(event);
    setHover(event.pointerType === 'mouse' || drag.current ? toRoom(point) : null);
    if (!pointers.current.has(event.pointerId)) return;
    pointers.current.set(event.pointerId, point);
    const current = drag.current;
    if (!current) return;
    if (current.mode === 'pinch') {
      const [a, b] = [...pointers.current.values()];
      if (!a || !b) return;
      const distance = Math.hypot(a.x - b.x, a.y - b.y);
      const target = clamp((current.zoom * distance) / Math.max(1, current.distance), 0.5, 6);
      zoomBy(target / zoom, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
    } else if (current.mode === 'pan') {
      setPan({ x: current.from.x + point.x - current.x, y: current.from.y + point.y - current.y });
    } else {
      if (!current.started) {
        if (Math.hypot(point.x - current.x, point.y - current.y) < 4) return;
        current.started = true;
        dispatch({ type: 'checkpoint' });
      }
      applyDrag(current, toRoom(point), snapping && !event.altKey);
    }
  };

  const onPointerUp = (event: PointerEvent<SVGSVGElement>) => {
    const current = drag.current;
    const point = local(event);
    pointers.current.delete(event.pointerId);
    if (pointers.current.size > 0) return;
    drag.current = null;
    setGuides([]);
    if (
      event.type === 'pointerup' &&
      current?.mode === 'pan' &&
      Math.hypot(point.x - current.x, point.y - current.y) < 4
    ) {
      dispatch({ type: 'select', selection: null });
    }
  };

  const nudge = (event: KeyboardEvent): { x: number; y: number } | null => {
    const step = gridStep(units) * (event.shiftKey ? 5 : 1);
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
    };
    const found = moves[event.key];
    return found ? { x: found[0], y: found[1] } : null;
  };

  const onItemKey = (event: KeyboardEvent, target: NonNullable<Selection>) => {
    const { type, id } = target;
    const move = nudge(event);
    const change = (next: (r: Room) => Room) => {
      event.preventDefault();
      edit(next);
    };
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      dispatch({ type: 'select', selection: target });
    } else if (event.key === 'Delete' || event.key === 'Backspace') {
      change((r) => ({
        ...r,
        windows: r.windows.filter((w) => w.id !== id),
        furniture: r.furniture.filter((f) => f.id !== id),
        zones: r.zones.filter((z) => z.id !== id),
      }));
    } else if (
      type === 'furniture' &&
      event.key.toLowerCase() === 'r' &&
      !event.ctrlKey &&
      !event.metaKey
    ) {
      change((r) => turnFurniture(r, id));
    } else if (move) {
      change((r) => ({
        ...r,
        windows: r.windows.map((w) =>
          w.id === id
            ? {
                ...w,
                offset: w.offset + (w.wall === 'top' || w.wall === 'bottom' ? move.x : move.y),
              }
            : w,
        ),
        furniture: r.furniture.map((f) =>
          f.id === id ? { ...f, x: f.x + move.x, y: f.y + move.y } : f,
        ),
        zones: r.zones.map((z) => (z.id === id ? { ...z, x: z.x + move.x, y: z.y + move.y } : z)),
      }));
    }
  };

  // ---- Compass frame -------------------------------------------------------------------------

  const frame = (azimuth: number, extra = 0) => {
    const angle = ((azimuth - room.bearing) * Math.PI) / 180;
    const dx = Math.sin(angle);
    const dy = -Math.cos(angle);
    const halfWidth = (room.width * scale) / 2 + wall + ring + extra;
    const halfDepth = (room.depth * scale) / 2 + wall + ring + extra;
    const t = Math.min(
      halfWidth / Math.max(1e-9, Math.abs(dx)),
      halfDepth / Math.max(1e-9, Math.abs(dy)),
    );
    return { x: px(room.width / 2) + dx * t, y: py(room.depth / 2) + dy * t };
  };
  const dayPath = useMemo(() => {
    const azimuths: (number | null)[] = [];
    for (let t = 0; t <= day.lengthMinutes; t += 6) {
      const position = sunAt(day, room.place, t);
      azimuths.push(position.elevation > 0 ? position.azimuth : null);
    }
    return azimuths;
  }, [day, room.place]);
  let path = '';
  let pen = false;
  for (const azimuth of dayPath) {
    if (azimuth === null) {
      pen = false;
      continue;
    }
    const p = frame(azimuth);
    path += `${pen ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
    pen = true;
  }
  const sunPoint = frame(sun.azimuth);
  const reading =
    heat && hover && hover.x >= 0 && hover.y >= 0 && hover.x <= room.width && hover.y <= room.depth
      ? minutesAt(heat.grid, room, hover.x, hover.y)
      : null;
  const labelled = (text: string, width: number) => text.length * 6.6 + 8 < width;

  return (
    <div className="plan-area">
      <div className="plan-tools">
        {toolbar}
        <div className="tool-group">
          <IconButton
            icon="magnet"
            label="Snap to walls and furniture"
            pressed={snapping}
            onClick={() => {
              setSnapping(!snapping);
            }}
          />
          <IconButton
            icon="minus"
            label="Zoom out"
            onClick={() => {
              zoomBy(1 / 1.25);
            }}
          />
          <IconButton
            icon="plus"
            label="Zoom in"
            onClick={() => {
              zoomBy(1.25);
            }}
          />
          <IconButton icon="fit" label="Fit the room" onClick={resetView} />
        </div>
      </div>
      <div className="plan" ref={box}>
        <canvas ref={canvas} aria-hidden="true" />
        <svg
          ref={svg}
          role="group"
          aria-label={`Floor plan of ${room.name}`}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onPointerLeave={() => {
            setHover(null);
          }}
        >
          <defs>
            <pattern
              id="hatch"
              width="8"
              height="8"
              patternUnits="userSpaceOnUse"
              patternTransform="rotate(45)"
            >
              <rect width="8" height="8" className="hatch-ground" />
              <path d="M0 0V8" className="hatch-line" />
            </pattern>
          </defs>

          <g className="compass" aria-hidden="true">
            <path d={path} className="day-path" />
            {(['N', 'E', 'S', 'W'] as const).map((letter, i) => {
              const p = frame(i * 90, 18);
              return (
                <text key={letter} x={p.x} y={p.y} className={letter === 'N' ? 'north' : ''}>
                  {letter}
                </text>
              );
            })}
            <circle
              cx={sunPoint.x}
              cy={sunPoint.y}
              r={isDay ? 11 : 7}
              className={isDay ? 'sun-dot' : 'sun-dot sun-down'}
            />
          </g>

          <g className="dimensions" aria-hidden="true">
            <Dimension
              x1={px(0)}
              y1={py(room.depth) + wall + 16}
              x2={px(room.width)}
              y2={py(room.depth) + wall + 16}
              text={formatLength(room.width, units)}
            />
            <Dimension
              x1={px(0) - wall - 16}
              y1={py(0)}
              x2={px(0) - wall - 16}
              y2={py(room.depth)}
              text={formatLength(room.depth, units)}
            />
          </g>

          <path
            className="wall"
            fillRule="evenodd"
            d={`M${px(0) - wall} ${py(0) - wall}H${px(room.width) + wall}V${py(room.depth) + wall}H${px(0) - wall}zM${px(0)} ${py(0)}V${py(room.depth)}H${px(room.width)}V${py(0)}z`}
          />

          {room.zones.map((zone) => {
            const target = { type: 'zone', id: zone.id } as const;
            const selected = selection?.id === zone.id;
            const w = zone.width * scale;
            const h = zone.depth * scale;
            return (
              <g
                key={zone.id}
                className={`item zone ${selected ? 'selected' : ''}`}
                tabIndex={0}
                role="button"
                aria-pressed={selected}
                aria-label={`${zone.name}, blocked area, ${where(zone, units)}`}
                transform={`translate(${px(zone.x)} ${py(zone.y)})`}
                onPointerDown={(event) => {
                  grabItem(event, target, zone);
                }}
                onKeyDown={(event) => {
                  onItemKey(event, target);
                }}
              >
                <rect width={w} height={h} fill="url(#hatch)" />
                {labelled(zone.name, w) && (
                  <text x={w / 2} y={h / 2}>
                    {zone.name}
                  </text>
                )}
                {selected && (
                  <Handle
                    x={w}
                    y={h}
                    onGrab={(event) => {
                      grabItem(event, target, zone, 'resize');
                    }}
                  />
                )}
              </g>
            );
          })}

          {room.windows.map((w, i) => {
            const target = { type: 'window', id: w.id } as const;
            const selected = selection?.id === w.id;
            const b = windowBox(room, w, wall / scale);
            const x = px(b.x);
            const y = py(b.y);
            const width = b.width * scale;
            const height = b.height * scale;
            const along = w.wall === 'top' || w.wall === 'bottom';
            const corner = along ? { x: w.offset, y: 0 } : { x: 0, y: w.offset };
            const grow = 10;
            return (
              <g
                key={w.id}
                className={`item window ${selected ? 'selected' : ''}`}
                tabIndex={0}
                role="button"
                aria-pressed={selected}
                aria-label={`Window ${i + 1}, facing ${compassName(wallBearing(w.wall, room.bearing))}, ${formatLength(w.width, units)} wide, ${formatLength(w.offset, units)} along the ${w.wall} wall`}
                onPointerDown={(event) => {
                  grabItem(event, target, corner);
                }}
                onKeyDown={(event) => {
                  onItemKey(event, target);
                }}
              >
                <rect
                  className="hit"
                  x={x - (along ? 0 : grow)}
                  y={y - (along ? grow : 0)}
                  width={width + (along ? 0 : 2 * grow)}
                  height={height + (along ? 2 * grow : 0)}
                />
                <rect className="glass" x={x} y={y} width={width} height={height} />
                <path
                  className="pane"
                  d={
                    along ? `M${x} ${y + height / 2}h${width}` : `M${x + width / 2} ${y}v${height}`
                  }
                />
                {selected && (
                  <>
                    <Handle
                      x={along ? x : x + width / 2}
                      y={along ? y + height / 2 : y}
                      onGrab={(event) => {
                        grabItem(event, target, corner, 'resize-start');
                      }}
                    />
                    <Handle
                      x={along ? x + width : x + width / 2}
                      y={along ? y + height / 2 : y + height}
                      onGrab={(event) => {
                        grabItem(event, target, corner, 'resize');
                      }}
                    />
                  </>
                )}
              </g>
            );
          })}

          {room.furniture.map((item) => {
            const target = { type: 'furniture', id: item.id } as const;
            const selected = selection?.id === item.id;
            const r = footprint(item);
            const w = r.width * scale;
            const h = r.depth * scale;
            return (
              <g
                key={item.id}
                className={`item furniture ${selected ? 'selected' : ''}`}
                tabIndex={0}
                role="button"
                aria-pressed={selected}
                aria-label={`${item.name}, ${where(r, units)}`}
                transform={`translate(${px(r.x)} ${py(r.y)})`}
                onPointerDown={(event) => {
                  grabItem(event, target, r);
                }}
                onKeyDown={(event) => {
                  onItemKey(event, target);
                }}
              >
                <rect className="body" width={w} height={h} rx={3} />
                <g
                  className="glyph"
                  transform={`translate(${w / 2} ${h / 2}) rotate(${item.rotation}) translate(${(-item.width * scale) / 2} ${(-item.depth * scale) / 2})`}
                >
                  <FurnitureGlyph kind={item.kind} w={item.width * scale} h={item.depth * scale} />
                </g>
                {labelled(item.name, w) && h > 20 && (
                  <text x={w / 2} y={h / 2}>
                    {item.name}
                  </text>
                )}
                {selected && (
                  <Handle
                    x={w}
                    y={h}
                    onGrab={(event) => {
                      grabItem(event, target, r, 'resize');
                    }}
                  />
                )}
              </g>
            );
          })}

          {placements?.list.map((place, i) => {
            const r = footprint({ ...placements.item, ...place });
            const active = i === placements.active;
            return (
              <g
                key={i}
                className={`place ${active ? 'active' : ''}`}
                aria-hidden="true"
                transform={`translate(${px(r.x)} ${py(r.y)})`}
                onPointerDown={(event) => {
                  event.stopPropagation();
                  placements.pick(i);
                }}
              >
                <rect width={r.width * scale} height={r.depth * scale} rx={3} />
                <circle cx={(r.width * scale) / 2} cy={(r.depth * scale) / 2} r={12} />
                <text x={(r.width * scale) / 2} y={(r.depth * scale) / 2}>
                  {i + 1}
                </text>
              </g>
            );
          })}

          {guides.map((guide) => (
            <line
              key={guide.axis}
              className="guide"
              {...(guide.axis === 'x'
                ? { x1: px(guide.at), x2: px(guide.at), y1: py(0), y2: py(room.depth) }
                : { y1: py(guide.at), y2: py(guide.at), x1: px(0), x2: px(room.width) })}
            />
          ))}

          {spotMinutes !== null && (
            <g
              className="spot"
              tabIndex={0}
              role="button"
              aria-label={`Checked spot, ${formatDuration(spotMinutes)} of direct sun. Use the arrow keys to move it.`}
              transform={`translate(${px(room.spot.x)} ${py(room.spot.y)})`}
              onPointerDown={(event) => {
                grabItem(event, { type: 'spot' }, room.spot);
              }}
              onKeyDown={(event) => {
                const move = nudge(event);
                if (!move) return;
                event.preventDefault();
                edit((r) => ({ ...r, spot: { x: r.spot.x + move.x, y: r.spot.y + move.y } }));
              }}
            >
              <circle r={20} className="hit" />
              <circle r={8} className="spot-ring" />
              <circle r={2.5} className="spot-dot" />
            </g>
          )}
        </svg>

        {reading !== null && hover && (
          <div
            className="reading"
            style={{ transform: `translate(${px(hover.x) + 14}px, ${py(hover.y) - 34}px)` }}
          >
            {formatDuration(reading)}
          </div>
        )}
      </div>
    </div>
  );
}

function where(rect: Rect, units: 'metric' | 'imperial') {
  return `${formatLength(rect.x, units)} from the left, ${formatLength(rect.y, units)} from the top`;
}

/** Turns a piece by 90 degrees about its centre. */
export function turnFurniture(room: Room, id: string): Room {
  return {
    ...room,
    furniture: room.furniture.map((item) => {
      if (item.id !== id) return item;
      const before = footprint(item);
      const rotation = ((item.rotation + 90) % 360) as Furniture['rotation'];
      return {
        ...item,
        rotation,
        x: item.x + (before.width - before.depth) / 2,
        y: item.y + (before.depth - before.width) / 2,
      };
    }),
  };
}

function Handle({ x, y, onGrab }: { x: number; y: number; onGrab: (event: PointerEvent) => void }) {
  return (
    <g className="handle" transform={`translate(${x} ${y})`} onPointerDown={onGrab}>
      <circle r={16} className="hit" />
      <circle r={6} />
    </g>
  );
}

function Dimension(props: { x1: number; y1: number; x2: number; y2: number; text: string }) {
  const { x1, y1, x2, y2, text } = props;
  const upright = x1 === x2;
  const end = upright ? `h-4h8` : `v-4v8`;
  const cx = (x1 + x2) / 2;
  const cy = (y1 + y2) / 2;
  return (
    <>
      <path d={`M${x1} ${y1}L${x2} ${y2}M${x1} ${y1}${end}M${x2} ${y2}${end}`} />
      <text x={cx} y={cy} transform={upright ? `rotate(-90 ${cx} ${cy})` : undefined}>
        {text}
      </text>
    </>
  );
}
