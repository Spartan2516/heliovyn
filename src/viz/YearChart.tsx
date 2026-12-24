import { useEffect, useRef, useState } from 'react';
import { YEAR_SLOTS, type SpotYear } from '../simulation/spot';
import { addDays } from '../solar/time';
import { formatClock, formatDate, formatDuration, formatHour } from '../ui/format';

const COLOR = ['#c9c6c0', '#efe8d8', '#e8ab1c'] as const;
const MONTHS = Array.from({ length: 12 }, (_, i) =>
  new Intl.DateTimeFormat(undefined, { month: 'short', timeZone: 'UTC' }).format(
    Date.UTC(2026, i, 1),
  ),
);

/** Every day of the year across, clock time down. Gold marks direct sun at the checked spot. */
export function YearChart({ year }: { year: SpotYear }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [at, setAt] = useState<{ day: number; slot: number } | null>(null);
  useEffect(() => {
    const element = canvas.current;
    const context = element?.getContext('2d');
    if (!element || !context) return;
    element.width = year.days;
    element.height = YEAR_SLOTS;
    for (let day = 0; day < year.days; day++) {
      for (let slot = 0; slot < YEAR_SLOTS; slot++) {
        context.fillStyle = COLOR[year.state[day * YEAR_SLOTS + slot] ?? 0] ?? COLOR[0];
        context.fillRect(day, slot, 1, 1);
      }
    }
  }, [year]);
  const total = year.minutes.reduce((a, b) => a + b, 0);
  const sunny = year.minutes.filter((m) => m > 0).length;
  const date = (day: number) => addDays(`${year.year}-01-01`, day);
  const state = at ? year.state[at.day * YEAR_SLOTS + at.slot] : undefined;
  return (
    <figure className="year">
      <div className="year-plot">
        <div className="year-hours" aria-hidden="true">
          {[0, 6, 12, 18, 24].map((h) => (
            <span key={h} style={{ top: `${(h / 24) * 100}%` }}>
              {formatHour((h % 24) * 60)}
            </span>
          ))}
        </div>
        <canvas
          ref={canvas}
          role="img"
          aria-label={`Direct sun at the checked spot through ${year.year}: ${sunny} days with some sun, ${formatDuration(total / year.days)} a day on average.`}
          onPointerMove={(event) => {
            const bounds = event.currentTarget.getBoundingClientRect();
            const day = Math.floor(((event.clientX - bounds.left) / bounds.width) * year.days);
            const slot = Math.floor(((event.clientY - bounds.top) / bounds.height) * YEAR_SLOTS);
            setAt({
              day: Math.max(0, Math.min(year.days - 1, day)),
              slot: Math.max(0, Math.min(YEAR_SLOTS - 1, slot)),
            });
          }}
          onPointerLeave={() => {
            setAt(null);
          }}
        />
        <div className="year-months" aria-hidden="true">
          {MONTHS.map((month) => (
            <span key={month}>{month}</span>
          ))}
        </div>
      </div>
      <figcaption>
        <span className="key">
          <span>
            <i style={{ background: COLOR[2] }} />
            Direct sun here
          </span>
          <span>
            <i style={{ background: COLOR[1] }} />
            Sun is up
          </span>
          <span>
            <i style={{ background: COLOR[0] }} />
            Night
          </span>
        </span>
        <span>
          {at
            ? `${formatDate(date(at.day))}, ${formatClock(at.slot * (1440 / YEAR_SLOTS))}: ${['night', 'sun is up, but not here', 'direct sun'][state ?? 0] ?? ''}. ${formatDuration(year.minutes[at.day] ?? 0)} that day.`
            : `${sunny} days with some direct sun, ${formatDuration(total / year.days)} a day on average.`}
        </span>
      </figcaption>
    </figure>
  );
}
