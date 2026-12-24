import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useStudio } from '../app/state';
import { sunVector, type Vec3 } from '../geometry/coords';
import { fromWall } from '../geometry/rays';
import { lightShaft } from '../geometry/surfaces';
import {
  WALLS,
  footprint,
  wallLength,
  type Furniture,
  type Room,
  type WallId,
} from '../rooms/model';
import type { SunPosition } from '../solar/position';
import { useSize } from '../ui/useSize';
import { prepareCanvas } from '../viz/heat';

const TILT = (34 * Math.PI) / 180;
const FILL: Record<Furniture['kind'], [number, number, number]> = {
  desk: [205, 178, 142],
  table: [205, 178, 142],
  shelf: [190, 162, 126],
  wardrobe: [214, 203, 186],
  bed: [226, 221, 211],
  sofa: [170, 176, 178],
  armchair: [186, 160, 140],
  plant: [136, 158, 122],
  other: [205, 199, 188],
};

type Point = [number, number];

/** A see-through view of the room with the light drawn where it lands on the floor and walls. */
export function RoomView3D({ sun, toolbar }: { sun: SunPosition; toolbar?: ReactNode }) {
  const { room } = useStudio();
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const size = useSize(box);
  const [turn, setTurn] = useState(-28);
  const drag = useRef<{ x: number; turn: number } | null>(null);

  useEffect(() => {
    if (!canvas.current) return;
    const context = prepareCanvas(canvas.current, size.width, size.height);
    if (context) draw(context, size, room, sun, turn);
  }, [size, room, sun, turn]);

  const turnBy = (degrees: number) => {
    setTurn((t) => ((((t + degrees + 180) % 360) + 360) % 360) - 180);
  };

  return (
    <div className="plan-area">
      <div className="plan-tools">{toolbar}</div>
      <div className="plan" ref={box}>
        <canvas
          ref={canvas}
          className="view-3d"
          role="slider"
          tabIndex={0}
          aria-label="3D view of the room. Turn it with the left and right arrow keys."
          aria-valuemin={-180}
          aria-valuemax={180}
          aria-valuenow={Math.round(turn)}
          aria-valuetext={`Turned ${Math.round(turn)} degrees`}
          onPointerDown={(event) => {
            event.currentTarget.setPointerCapture(event.pointerId);
            drag.current = { x: event.clientX, turn };
          }}
          onPointerMove={(event) => {
            if (!drag.current) return;
            turnBy(drag.current.turn + (event.clientX - drag.current.x) * 0.4 - turn);
          }}
          onPointerUp={() => {
            drag.current = null;
          }}
          onPointerCancel={() => {
            drag.current = null;
          }}
          onKeyDown={(event) => {
            const by = { ArrowLeft: -5, ArrowRight: 5 }[event.key];
            if (by === undefined) return;
            event.preventDefault();
            turnBy(by);
          }}
        />
        <p className="view-hint">Drag to turn. Furniture does not cast shadows.</p>
      </div>
    </div>
  );
}

function draw(
  context: CanvasRenderingContext2D,
  size: { width: number; height: number },
  room: Room,
  sun: SunPosition,
  turn: number,
) {
  const angle = (turn * Math.PI) / 180;
  const radius = Math.hypot(room.width, room.depth) / 2;
  const scale = Math.min(
    (size.width - 40) / (2 * radius),
    (size.height - 90) / (2 * radius * Math.sin(TILT) + room.height * Math.cos(TILT)),
  );
  const depthOf = (p: Vec3) =>
    (p.x - room.width / 2) * Math.sin(angle) + (p.y - room.depth / 2) * Math.cos(angle);
  const project = (p: Vec3): Point => {
    const x = (p.x - room.width / 2) * Math.cos(angle) - (p.y - room.depth / 2) * Math.sin(angle);
    return [
      size.width / 2 + x * scale,
      size.height / 2 +
        20 +
        (depthOf(p) * Math.sin(TILT) - (p.z - room.height / 2) * Math.cos(TILT)) * scale,
    ];
  };
  const polygon = (points: Vec3[], fill: string | null, stroke?: string, width = 1) => {
    context.beginPath();
    for (const p of points) context.lineTo(...project(p));
    context.closePath();
    if (fill) {
      context.fillStyle = fill;
      context.fill();
    }
    if (stroke) {
      context.strokeStyle = stroke;
      context.lineWidth = width;
      context.stroke();
    }
  };
  const up = sun.elevation > 0;
  const onWall = (wall: WallId, u: number, z: number): Vec3 => ({
    ...fromWall(room, wall, 0, u),
    z,
  });
  const wallFace = (wall: WallId) => {
    const length = wallLength(room, wall);
    return [
      onWall(wall, 0, 0),
      onWall(wall, length, 0),
      onWall(wall, length, room.height),
      onWall(wall, 0, room.height),
    ];
  };
  const middle = (wall: WallId) => onWall(wall, wallLength(room, wall) / 2, 0);
  const isFar = (wall: WallId) => depthOf(middle(wall)) < -1e-6;
  const windowFace = (w: Room['windows'][number]) => [
    onWall(w.wall, w.offset, w.sill),
    onWall(w.wall, w.offset + w.width, w.sill),
    onWall(w.wall, w.offset + w.width, w.sill + w.height),
    onWall(w.wall, w.offset, w.sill + w.height),
  ];

  const floor = [
    { x: 0, y: 0, z: 0 },
    { x: room.width, y: 0, z: 0 },
    { x: room.width, y: room.depth, z: 0 },
    { x: 0, y: room.depth, z: 0 },
  ];
  polygon(floor, up ? '#ddd5c5' : '#80858f');
  for (const wall of WALLS.filter(isFar)) {
    const side = wall === 'left' || wall === 'right';
    polygon(wallFace(wall), up ? (side ? '#e9e2d4' : '#f1ebdf') : side ? '#8e939c' : '#989da5');
  }

  const toSun = sunVector(sun.azimuth, sun.elevation, room.bearing);
  const shafts = up
    ? room.windows.flatMap((w) => lightShaft(room, w, toSun, sun.elevation) ?? [])
    : [];
  for (const { patches } of shafts) {
    for (const { surface, outline } of patches) {
      if (surface === 'floor' || isFar(surface)) polygon(outline, '#ffd567');
    }
  }
  for (const w of room.windows.filter((w) => isFar(w.wall))) {
    polygon(windowFace(w), up ? '#fffaf0' : '#5a6170', '#3b3935', 2);
  }
  for (const wall of WALLS.filter(isFar)) polygon(wallFace(wall), null, '#3b3935', 1.5);
  polygon(floor, null, '#3b3935', 1.5);

  const items = room.furniture
    .map((item) => ({ item, r: footprint(item) }))
    .sort(
      (a, b) =>
        depthOf({ x: a.r.x + a.r.width / 2, y: a.r.y + a.r.depth / 2, z: 0 }) -
        depthOf({ x: b.r.x + b.r.width / 2, y: b.r.y + b.r.depth / 2, z: 0 }),
    );
  for (const { item, r } of items) {
    const corners: Point[] = [
      [r.x, r.y],
      [r.x + r.width, r.y],
      [r.x + r.width, r.y + r.depth],
      [r.x, r.y + r.depth],
    ];
    const at = ([x, y]: Point, z: number): Vec3 => ({ x, y, z });
    const [red, green, blue] = FILL[item.kind];
    const shade = (f: number) =>
      `rgb(${red * f * (up ? 1 : 0.68)} ${green * f * (up ? 1 : 0.7)} ${blue * f * (up ? 1 : 0.78)})`;
    const center = depthOf({ x: r.x + r.width / 2, y: r.y + r.depth / 2, z: 0 });
    corners.forEach((a, i) => {
      const b = corners[(i + 1) % 4] ?? a;
      const face = depthOf({ x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, z: 0 });
      if (face <= center) return;
      polygon(
        [at(a, 0), at(b, 0), at(b, item.height), at(a, item.height)],
        shade(i % 2 ? 0.8 : 0.88),
        '#57534b',
      );
    });
    polygon(
      corners.map((c) => at(c, item.height)),
      shade(1),
      '#57534b',
    );
  }

  for (const { opening, landing } of shafts) {
    opening.forEach((a, i) => {
      const j = (i + 1) % 4;
      const [b, c, d] = [opening[j], landing[j], landing[i]];
      if (b && c && d) polygon([a, b, c, d], 'rgb(255 214 100 / .13)');
    });
  }
  context.setLineDash([4, 4]);
  for (const w of room.windows.filter((w) => !isFar(w.wall))) {
    polygon(windowFace(w), 'rgb(255 255 255 / .18)', '#57534b');
  }
  context.setLineDash([]);
}
