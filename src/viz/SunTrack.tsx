import { useMemo, useRef } from 'react';
import { compassName } from '../geometry/coords';
import { sunAt, sunDay, type Place } from '../solar/day';
import { wallClock, type LocalDay } from '../solar/time';
import type { Period } from '../simulation/spot';
import { useSize } from '../ui/useSize';
import { formatClock, formatDuration, formatHour } from '../ui/format';

const HEIGHT = 112;
const GROUND = 78;
const TOP = 14;

/**
 * The time control. The sun's height through the day is drawn as a curve, and the handle is the
 * sun itself. Direct sun at the checked spot is marked along the ground.
 */
export function SunTrack({
  day,
  place,
  elapsed,
  periods,
  onChange,
}: {
  day: LocalDay;
  place: Place;
  elapsed: number;
  periods: Period[];
  onChange: (elapsed: number) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const width = Math.max(200, useSize(box).width);
  const pad = 14;
  const x = (t: number) => pad + (t / day.lengthMinutes) * (width - 2 * pad);
  const { curve, facts } = useMemo(() => {
    const points: [number, number][] = [];
    for (let t = 0; t <= day.lengthMinutes; t += 10)
      points.push([t, sunAt(day, place, t).elevation]);
    return { curve: points, facts: sunDay(day, place) };
  }, [day, place]);
  // Fill the height on low winter days too, without making a very low sun look high.
  const ceiling = Math.max(35, facts.noonElevation);
  const y = (elevation: number) =>
    elevation >= 0
      ? GROUND - (elevation / ceiling) * (GROUND - TOP)
      : GROUND - Math.max(-14, elevation) * 0.9;
  const line = curve.map(([t, e]) => `${x(t).toFixed(1)},${y(e).toFixed(1)}`).join('L');
  const sun = sunAt(day, place, elapsed);
  const clock = formatClock(wallClock(day, elapsed));
  const up = sun.elevation > 0;
  const ticks = Array.from({ length: Math.floor(day.lengthMinutes / 60) + 1 }, (_, i) => i * 60);
  const every = width < 460 ? 6 : 3;

  const move = (next: number) => {
    onChange(Math.max(0, Math.min(day.lengthMinutes - 1, Math.round(next))));
  };
  const fromPointer = (clientX: number) => {
    const left = box.current?.getBoundingClientRect().left ?? 0;
    move(((clientX - left - pad) / (width - 2 * pad)) * day.lengthMinutes);
  };
  const litTotal = periods.reduce((sum, p) => sum + p.elapsedTo - p.elapsedFrom, 0);

  return (
    <div
      ref={box}
      className="sun-track"
      role="slider"
      tabIndex={0}
      aria-label="Time of day"
      aria-valuemin={0}
      aria-valuemax={day.lengthMinutes - 1}
      aria-valuenow={Math.round(elapsed)}
      aria-valuetext={
        up
          ? `${clock}, sun ${Math.round(sun.elevation)} degrees high in the ${compassName(sun.azimuth)}`
          : `${clock}, sun below the horizon`
      }
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId);
        fromPointer(event.clientX);
      }}
      onPointerMove={(event) => {
        if (event.currentTarget.hasPointerCapture(event.pointerId)) fromPointer(event.clientX);
      }}
      onKeyDown={(event) => {
        const jump: Record<string, number> = {
          ArrowRight: elapsed + 5,
          ArrowUp: elapsed + 5,
          ArrowLeft: elapsed - 5,
          ArrowDown: elapsed - 5,
          PageUp: elapsed + 60,
          PageDown: elapsed - 60,
          Home: facts.sunrise ?? 0,
          End: facts.sunset ?? day.lengthMinutes - 1,
        };
        const next = jump[event.key];
        if (next === undefined) return;
        event.preventDefault();
        move(next);
      }}
    >
      <svg width={width} height={HEIGHT} aria-hidden="true">
        <defs>
          <clipPath id="above-ground">
            <rect x={0} y={0} width={width} height={GROUND} />
          </clipPath>
        </defs>
        <g clipPath="url(#above-ground)">
          <path
            d={`M${x(0)},${GROUND}L${line}L${x(day.lengthMinutes)},${GROUND}z`}
            className="sky"
          />
          <path d={`M${line}`} className="sun-path" />
        </g>
        <path d={`M${line}`} className="sun-path-below" />
        <line x1={pad} x2={width - pad} y1={GROUND} y2={GROUND} className="ground" />
        {periods.map((p) => (
          <rect
            key={p.elapsedFrom}
            className="lit"
            x={x(p.elapsedFrom)}
            width={Math.max(2, x(p.elapsedTo) - x(p.elapsedFrom))}
            y={GROUND - 3}
            height={6}
            rx={3}
          />
        ))}
        {ticks.map((t) => {
          const hour = wallClock(day, t);
          const labelled = (hour / 60) % every === 0;
          return (
            <g key={t}>
              <line
                x1={x(t)}
                x2={x(t)}
                y1={GROUND + 6}
                y2={GROUND + (labelled ? 12 : 9)}
                className="tick"
              />
              {labelled && (
                <text
                  x={x(t)}
                  y={GROUND + 26}
                  textAnchor={t === 0 ? 'start' : t === day.lengthMinutes ? 'end' : 'middle'}
                >
                  {formatHour(hour)}
                </text>
              )}
            </g>
          );
        })}
        <line
          x1={x(elapsed)}
          x2={x(elapsed)}
          y1={y(sun.elevation)}
          y2={GROUND + 6}
          className="now"
        />
        <circle
          cx={x(elapsed)}
          cy={y(sun.elevation)}
          r={up ? 9 : 7}
          className={up ? 'sun-dot' : 'sun-dot sun-down'}
        />
      </svg>
      <p className="sr-only">
        {litTotal > 0
          ? `The checked spot gets ${formatDuration(litTotal)} of direct sun.`
          : 'The checked spot gets no direct sun.'}
      </p>
    </div>
  );
}
