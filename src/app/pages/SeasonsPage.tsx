import { useMemo } from 'react';
import { footprint } from '../../rooms/model';
import { spotDay } from '../../simulation/spot';
import { DETAIL } from '../../simulation/exposure';
import { seasonsOf } from '../../solar/day';
import { compassName } from '../../geometry/coords';
import { TaskStatus } from '../../ui/controls';
import { formatClock, formatDate, formatDuration, formatHour } from '../../ui/format';
import { Legend } from '../../viz/Legend';
import { MiniPlan } from '../../viz/MiniPlan';
import { YearChart } from '../../viz/YearChart';
import { scaleTop } from '../../viz/palette';
import { DetailField, HeightField } from '../panels/SunlightPanel';
import { GOALS, goalOf, pieceFor, placementRequest } from '../placement';
import { useStudio } from '../state';
import { useTask, useTasks } from '../useTask';
import { lightOnly } from '../light';

export function SeasonsPage({ onSetGoal }: { onSetGoal: () => void }) {
  const { room, view, setView, setup } = useStudio();
  const year = Number(view.date.slice(0, 4));
  const { cell, step } = DETAIL[view.detail];
  const seasons = useMemo(() => seasonsOf(year, room.place.latitude), [year, room.place.latitude]);
  const item = pieceFor(room, setup);
  const days = useTasks(
    'day',
    seasons.map(({ date }) => ({
      room: lightOnly(room),
      date,
      height: view.height,
      settings: { cell, step },
    })),
  );
  const requests = seasons.flatMap(
    ({ date }) =>
      placementRequest(room, item, { ...setup, yearRound: false }, { ...view, date }) ?? [],
  );
  const plans = useTasks('place', requests.length ? requests : null);
  const whole = useTask('year', {
    room: lightOnly(room),
    year,
    height: view.height,
    at: room.spot,
  });
  const spots = useMemo(
    () => seasons.map(({ date }) => spotDay(room, date, view.height, room.spot)),
    [seasons, room, view.height],
  );
  const top = scaleTop(Math.max(0, ...(days.output ?? []).map((d) => d.summary.most)));
  const showPlans = Boolean(item && requests.length && plans.output);

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1>{room.name} through the year</h1>
          <p>
            Direct sun on one clear day per season in {room.place.name}. The top wall faces{' '}
            {compassName(room.bearing)}.
          </p>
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
      <TaskStatus state={days} what="simulating the seasons" />

      <div className="season-grid">
        {seasons.map((season, i) => {
          const day = days.output?.[i];
          const spot = spots[i];
          const best = showPlans ? plans.output?.[i]?.best[0] : undefined;
          return (
            <article key={season.id}>
              <h2>
                {season.label} <small>{formatDate(season.date)}</small>
              </h2>
              <MiniPlan
                room={room}
                grid={day?.grid ?? null}
                top={top}
                label={`${season.label} heatmap. The room averages ${formatDuration(day?.summary.average ?? 0)} of direct sun.`}
                mark={best && item ? footprint({ ...item, ...best }) : null}
                hidden={best && item ? item.id : null}
              >
                <circle cx={room.spot.x} cy={room.spot.y} r={0.09} className="mini-spot" />
              </MiniPlan>
              <dl className="figures">
                <div>
                  <dt>Room average</dt>
                  <dd>{day ? formatDuration(day.summary.average) : '…'}</dd>
                </div>
                <div>
                  <dt>Checked spot</dt>
                  <dd>{formatDuration(spot?.minutes ?? 0)}</dd>
                </div>
                {item && (
                  <div>
                    <dt>Best {item.name.toLowerCase()} place</dt>
                    <dd>{best ? formatDuration(best.minutes) : plans.output ? 'no fit' : '…'}</dd>
                  </div>
                )}
              </dl>
            </article>
          );
        })}
      </div>
      <Legend top={top} caption="Direct sun over the day" />
      {item && (
        <p className="season-note">
          The gold outline is the best place for the {item.name.toLowerCase()} in each season, with
          the goal “{GOALS[goalOf(setup)].label.toLowerCase()}” between{' '}
          {setup.hours.map((h) => `${formatClock(h.from)} and ${formatClock(h.to)}`).join(', and ')}
          .{' '}
          <button type="button" className="link" onClick={onSetGoal}>
            Change the goal
          </button>
        </p>
      )}

      <section className="wide">
        <h2>When the sun reaches the checked spot</h2>
        <div className="season-lines">
          {seasons.map((season, i) => (
            <div key={season.id} className="season-line">
              <span>{season.label}</span>
              <div
                role="img"
                aria-label={
                  spots[i]?.periods.length
                    ? spots[i].periods
                        .map((p) => `${formatClock(p.from)} to ${formatClock(p.to)}`)
                        .join(', ')
                    : 'No direct sun'
                }
              >
                {spots[i]?.periods.map((p) => (
                  <i
                    key={p.elapsedFrom}
                    title={`${formatClock(p.from)} to ${formatClock(p.to)}`}
                    style={{
                      left: `${p.from / 14.4}%`,
                      width: `${Math.max(0.3, (p.to - p.from) / 14.4)}%`,
                    }}
                  />
                ))}
              </div>
              <span>{formatDuration(spots[i]?.minutes ?? 0)}</span>
            </div>
          ))}
          <div className="season-line season-axis" aria-hidden="true">
            <span />
            <div>
              {[0, 6, 12, 18].map((h) => (
                <span key={h} style={{ left: `${(h / 24) * 100}%` }}>
                  {formatHour(h * 60)}
                </span>
              ))}
            </div>
            <span />
          </div>
        </div>
      </section>

      <section className="wide">
        <h2>Every day of {year} at that spot</h2>
        <TaskStatus state={whole} what="going through the year" />
        {whole.output && <YearChart year={whole.output} />}
      </section>
    </div>
  );
}
