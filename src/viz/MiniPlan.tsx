import { useEffect, useRef, type ReactNode } from 'react';
import { footprint, type Rect, type Room } from '../rooms/model';
import type { ExposureGrid } from '../simulation/exposure';
import { heatImage } from './heat';
import { windowBox } from './shapes';

/** A small, read-only plan with its heatmap, used for side-by-side comparison. */
export function MiniPlan({
  room,
  grid,
  top,
  label,
  mark,
  hidden,
  span,
  children,
}: {
  room: Room;
  grid: ExposureGrid | null;
  /** Minutes at the bright end of the colour scale. */
  top: number;
  label: string;
  mark?: Rect | null;
  /** Furniture left out because `mark` stands in for it. */
  hidden?: string | null;
  /** Width in metres to scale to, so that two rooms can be drawn at the same scale. */
  span?: number;
  children?: ReactNode;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const element = canvas.current;
    if (!element || !grid) return;
    element.width = grid.columns * 4;
    element.height = grid.rows * 4;
    const context = element.getContext('2d');
    if (!context) return;
    context.imageSmoothingEnabled = true;
    context.drawImage(heatImage(grid, top), 0, 0, element.width, element.height);
  }, [grid, top]);
  const wall = Math.max(0.12, room.wallThickness);
  const box = `${-wall} ${-wall} ${room.width + 2 * wall} ${room.depth + 2 * wall}`;
  const share = (value: number, of: number) => `${(value / (of + 2 * wall)) * 100}%`;
  return (
    <div
      className="mini-plan"
      role="img"
      aria-label={label}
      style={{
        aspectRatio: `${room.width + 2 * wall} / ${room.depth + 2 * wall}`,
        width: span ? `${((room.width + 2 * wall) / span) * 100}%` : '100%',
      }}
    >
      <canvas
        ref={canvas}
        style={{
          left: share(wall, room.width),
          top: share(wall, room.depth),
          width: share(room.width, room.width),
          height: share(room.depth, room.depth),
        }}
      />
      <svg viewBox={box} aria-hidden="true">
        <path
          fillRule="evenodd"
          className="wall"
          d={`M${-wall} ${-wall}H${room.width + wall}V${room.depth + wall}H${-wall}zM0 0V${room.depth}H${room.width}V0z`}
        />
        {room.windows.map((w) => (
          <rect key={w.id} className="mini-window" {...windowBox(room, w, wall)} />
        ))}
        {room.furniture
          .filter((item) => item.id !== hidden)
          .map((item) => {
            const { x, y, width, depth } = footprint(item);
            return (
              <rect key={item.id} className="mini-item" x={x} y={y} width={width} height={depth} />
            );
          })}
        {mark && (
          <rect
            className="mini-mark"
            x={mark.x}
            y={mark.y}
            width={mark.width}
            height={mark.depth}
          />
        )}
        {children}
      </svg>
    </div>
  );
}
