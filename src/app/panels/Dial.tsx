import { useRef, type PointerEvent } from 'react';
import { compassLetters, compassName } from '../../geometry/coords';
import { wrapDegrees } from '../../solar/position';
import { useStudio } from '../state';

/** A small plan inside a compass. Turning it sets which way the top wall faces. */
export function Dial() {
  const { room, edit, dispatch } = useStudio();
  const svg = useRef<SVGSVGElement>(null);
  const dragging = useRef(false);
  const set = (bearing: number, keep: boolean) => {
    edit((r) => ({ ...r, bearing: wrapDegrees(Math.round(bearing)) }), keep);
  };
  const follow = (event: PointerEvent) => {
    const bounds = svg.current?.getBoundingClientRect();
    if (!bounds) return;
    const dx = event.clientX - bounds.left - bounds.width / 2;
    const dy = event.clientY - bounds.top - bounds.height / 2;
    set((Math.atan2(dx, -dy) * 180) / Math.PI, true);
  };
  const ratio = room.width / room.depth;
  const w = ratio > 1 ? 44 : 44 * ratio;
  const h = ratio > 1 ? 44 / ratio : 44;
  return (
    <svg
      ref={svg}
      className="dial"
      viewBox="-60 -60 120 120"
      role="slider"
      tabIndex={0}
      aria-label="Direction the top wall faces"
      aria-valuemin={0}
      aria-valuemax={359}
      aria-valuenow={Math.round(room.bearing) % 360}
      aria-valuetext={`${Math.round(room.bearing) % 360} degrees, ${compassName(room.bearing)}`}
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId);
        dragging.current = true;
        dispatch({ type: 'checkpoint' });
        follow(event);
      }}
      onPointerMove={(event) => {
        if (dragging.current) follow(event);
      }}
      onPointerUp={() => {
        dragging.current = false;
      }}
      onPointerCancel={() => {
        dragging.current = false;
      }}
      onKeyDown={(event) => {
        const step = event.shiftKey ? 15 : 1;
        const by = { ArrowRight: step, ArrowUp: step, ArrowLeft: -step, ArrowDown: -step }[
          event.key
        ];
        if (by === undefined) return;
        event.preventDefault();
        set(room.bearing + by, false);
      }}
    >
      <circle r={50} className="dial-face" />
      {Array.from({ length: 24 }, (_, i) => (
        <path
          key={i}
          d={`M0 -50V${i % 6 === 0 ? -43 : -47}`}
          transform={`rotate(${i * 15})`}
          className="tick"
        />
      ))}
      {[0, 90, 180, 270].map((degrees) => {
        const a = (degrees * Math.PI) / 180;
        return (
          <text key={degrees} x={Math.sin(a) * 36} y={-Math.cos(a) * 36}>
            {compassLetters(degrees)}
          </text>
        );
      })}
      <g transform={`rotate(${room.bearing})`}>
        <rect x={-w / 2} y={-h / 2} width={w} height={h} className="dial-room" />
        <path d={`M${-w / 2} ${-h / 2}H${w / 2}`} className="dial-wall" />
        <path d={`M0 ${-h / 2}V-50`} className="dial-hand" />
        <circle cy={-50} r={6} className="dial-knob" />
      </g>
    </svg>
  );
}
