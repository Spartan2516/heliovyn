import { useRef, useState } from 'react';
import { EXAMPLES } from '../../rooms/examples';
import { FURNITURE_TYPES, footprint, type Furniture, type Room } from '../../rooms/model';
import { DETAIL, type DayExposure } from '../../simulation/exposure';
import { seasonsOf, type SeasonId } from '../../solar/day';
import { Segmented, SelectField, TaskStatus } from '../../ui/controls';
import {
  formatClock,
  formatDate,
  formatDuration,
  formatHour,
  formatPercent,
} from '../../ui/format';
import { useSize } from '../../ui/useSize';
import { Legend } from '../../viz/Legend';
import { MiniPlan } from '../../viz/MiniPlan';
import { COLORS, scaleTop } from '../../viz/palette';
import { lightOnly } from '../light';
import { DetailField, HeightField } from '../panels/SunlightPanel';
import { GOALS, goalOf, pieceFor, placementRequest } from '../placement';
import { useStudio } from '../state';
import { useTasks } from '../useTask';

export function ComparePage() {
  const { room, library, view, setView, setup } = useStudio();
  const rooms: Room[] = [
    room,
    ...library.filter((r) => r.id !== room.id),
    ...EXAMPLES.map((e) => e.room).filter((r) => r.id !== room.id),
  ];
  const [ids, setIds] = useState<[string | null, string | null]>([null, null]);
  const [seasonId, setSeasonId] = useState<SeasonId>('winter');
  const find = (id: string | null) => rooms.find((r) => r.id === id);
  const a = find(ids[0]) ?? room;
  const b = find(ids[1]) ?? rooms.find((r) => r.id !== a.id) ?? room;
  const pair = [a, b] as const;
  const year = Number(view.date.slice(0, 4));
  const { cell, step } = DETAIL[view.detail];
  const dateFor = (r: Room) =>
    seasonsOf(year, r.place.latitude).find((s) => s.id === seasonId)?.date ?? view.date;

  const days = useTasks(
    'day',
    pair.map((r) => ({
      room: lightOnly(r),
      date: dateFor(r),
      height: view.height,
      settings: { cell, step },
    })),
  );
  // Place the same piece in both rooms, so that the rooms are compared and not the furniture.
  const chosen = pieceFor(room, setup);
  const piece: Furniture = {
    ...(chosen ?? { ...FURNITURE_TYPES.desk, kind: 'desk', name: 'Desk' }),
    id: 'compared-piece',
    x: 0,
    y: 0,
    rotation: 0,
  };
  const requests = pair.flatMap((r) => {
    // The piece itself, if this room has it, should not be in its own way.
    const others = r.furniture.filter((f) => f.id !== chosen?.id);
    return (
      placementRequest(
        { ...r, furniture: others },
        piece,
        { ...setup, yearRound: false },
        { ...view, date: dateFor(r) },
      ) ?? []
    );
  });
  const plans = useTasks('place', requests.length === 2 ? requests : null);
  const top = scaleTop(Math.max(0, ...(days.output ?? []).map((d) => d.summary.most)));
  const span = Math.max(...pair.map((r) => r.width + 2 * Math.max(0.12, r.wallThickness)));
  const labels = rooms.map((r) => ({
    value: r.id,
    label: `${r.name}${library.some((l) => l.id === r.id) || r.id === room.id ? '' : ' (example)'}`,
  }));
  const [first, second] = days.output ?? [];
  const rows: [string, (day: DayExposure) => string][] = [
    ['Room average', (d) => formatDuration(d.summary.average)],
    ['Sunniest point', (d) => formatDuration(d.summary.most)],
    ['Gets an hour or more', (d) => `${formatPercent(d.summary.overAnHour)} of the room`],
    [
      'First direct sun',
      (d) => (d.summary.firstLight === null ? 'never' : formatClock(d.summary.firstLight)),
    ],
    [
      'Last direct sun',
      (d) => (d.summary.lastLight === null ? 'never' : formatClock(d.summary.lastLight)),
    ],
    [
      'Most of the room lit',
      (d) =>
        d.summary.peak
          ? `${formatPercent(d.summary.peak.share)} at ${formatClock(d.summary.peak.clock)}`
          : 'never',
    ],
  ];

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1>Compare two rooms</h1>
          <p>Useful for choosing between apartments. Both plans are drawn to the same scale.</p>
        </div>
        <div className="page-controls">
          <div>
            <HeightField
              value={view.height}
              onChange={(height) => {
                setView({ height });
              }}
            />
          </div>
          <DetailField />
        </div>
      </header>
      <Segmented
        label="Season"
        value={seasonId}
        options={(['spring', 'summer', 'fall', 'winter'] as const).map((value) => ({
          value,
          label: value.charAt(0).toUpperCase() + value.slice(1),
        }))}
        onChange={setSeasonId}
      />
      <TaskStatus state={days} what="simulating both rooms" />
      <div className="compare-grid">
        {pair.map((r, i) => {
          const day = days.output?.[i];
          const plan = plans.output?.[i];
          const best = plan?.best[0];
          return (
            <article key={i}>
              <SelectField
                label={i === 0 ? 'First room' : 'Second room'}
                value={r.id}
                options={labels}
                onChange={(id) => {
                  setIds(i === 0 ? [id, b.id] : [a.id, id]);
                }}
              />
              <p className="compare-place">
                <i style={{ background: i ? COLORS.second : COLORS.first }} />
                {r.place.name}, {formatDate(dateFor(r))}
              </p>
              <MiniPlan
                room={{ ...r, furniture: r.furniture.filter((f) => f.id !== chosen?.id) }}
                grid={day?.grid ?? null}
                top={top}
                span={span}
                label={`${r.name} heatmap. The room averages ${formatDuration(day?.summary.average ?? 0)} of direct sun.`}
                mark={best ? footprint({ ...piece, ...best }) : null}
              />
            </article>
          );
        })}
      </div>
      <Legend top={top} caption="Direct sun over the day" />

      {first && second && (
        <>
          <section className="wide">
            <h2>How much of each room is in direct sun</h2>
            <ShareChart days={[first, second]} names={[a.name, b.name]} />
          </section>
          <section className="wide">
            <h2>In numbers</h2>
            <table>
              <thead>
                <tr>
                  <th scope="col">Direct sun</th>
                  <th scope="col">{a.name}</th>
                  <th scope="col">{b.name}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(([label, read]) => (
                  <tr key={label}>
                    <th scope="row">{label}</th>
                    <td>{read(first)}</td>
                    <td>{read(second)}</td>
                  </tr>
                ))}
                {plans.output && (
                  <tr>
                    <th scope="row">
                      Best place for a {piece.name.toLowerCase()}
                      <small>
                        {GOALS[goalOf(setup)].label},{' '}
                        {setup.hours
                          .map((h) => `${formatClock(h.from)} to ${formatClock(h.to)}`)
                          .join(', ')}
                      </small>
                    </th>
                    {plans.output.map((plan, i) => (
                      <td key={i}>
                        {plan.best[0]
                          ? `${plan.best[0].minutes < 0.5 ? 'No direct sun' : `${formatDuration(plan.best[0].minutes)} of sun`}, ${plan.compared.toLocaleString()} allowed positions`
                          : 'does not fit'}
                      </td>
                    ))}
                  </tr>
                )}
              </tbody>
            </table>
          </section>
        </>
      )}
    </div>
  );
}

function ShareChart({
  days,
  names,
}: {
  days: [DayExposure, DayExposure];
  names: [string, string];
}) {
  const [hover, setHover] = useState<number | null>(null);
  const box = useRef<HTMLElement>(null);
  const width = Math.max(260, useSize(box, { width: 720, height: 0 }).width);
  const height = 200;
  const pad = { left: 44, right: 12, top: 12, bottom: 28 };
  const most = Math.max(0.1, ...days.flatMap((d) => d.timeline.map((t) => t.share)));
  const limit = Math.ceil(most * 10) / 10;
  const x = (clock: number) => pad.left + (clock / 1440) * (width - pad.left - pad.right);
  const y = (share: number) =>
    height - pad.bottom - (share / limit) * (height - pad.top - pad.bottom);
  const at = (day: DayExposure, clock: number) => {
    const near = day.timeline.reduce<{ clock: number; share: number } | null>(
      (best, t) => (!best || Math.abs(t.clock - clock) < Math.abs(best.clock - clock) ? t : best),
      null,
    );
    return near && Math.abs(near.clock - clock) <= 15 ? near.share : 0;
  };
  const colors = [COLORS.first, COLORS.second];
  return (
    <figure className="share" ref={box}>
      <figcaption className="key">
        {names.map((name, i) => (
          <span key={i}>
            <i style={{ background: colors[i] }} /> {name}
            {hover !== null && days[i] && `: ${formatPercent(at(days[i], hover))}`}
          </span>
        ))}
        {hover !== null && <span>at {formatClock(hover)}</span>}
      </figcaption>
      <svg
        width={width}
        height={height}
        role="img"
        aria-label="Share of each room in direct sun through the day. The table below has the main figures."
        onPointerMove={(event) => {
          const bounds = event.currentTarget.getBoundingClientRect();
          const position = ((event.clientX - bounds.left) / bounds.width) * width;
          const clock = ((position - pad.left) / (width - pad.left - pad.right)) * 1440;
          setHover(clock >= 0 && clock <= 1440 ? clock : null);
        }}
        onPointerLeave={() => {
          setHover(null);
        }}
      >
        {[0, 0.5, 1].map((f) => (
          <g key={f}>
            <line
              x1={pad.left}
              x2={width - pad.right}
              y1={y(limit * f)}
              y2={y(limit * f)}
              className="grid-line"
            />
            <text x={pad.left - 8} y={y(limit * f)} textAnchor="end" dominantBaseline="central">
              {formatPercent(limit * f)}
            </text>
          </g>
        ))}
        {[0, 6, 12, 18, 24].map((h) => (
          <text
            key={h}
            x={x(h * 60)}
            y={height - 8}
            textAnchor={h === 0 ? 'start' : h === 24 ? 'end' : 'middle'}
          >
            {formatHour((h % 24) * 60)}
          </text>
        ))}
        {days.map((day, i) => {
          const points = day.timeline.map(
            (t) => `${x(t.clock).toFixed(1)} ${y(t.share).toFixed(1)}`,
          );
          return points.length ? (
            <path
              key={i}
              d={`M${points.join('L')}`}
              fill="none"
              stroke={colors[i]}
              strokeWidth={2}
              strokeLinejoin="round"
            />
          ) : null;
        })}
        {hover !== null && (
          <line x1={x(hover)} x2={x(hover)} y1={pad.top} y2={height - pad.bottom} className="now" />
        )}
      </svg>
    </figure>
  );
}
