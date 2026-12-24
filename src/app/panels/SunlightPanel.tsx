import type { DayExposure, Detail } from '../../simulation/exposure';
import { DETAIL } from '../../simulation/exposure';
import type { SpotDay } from '../../simulation/spot';
import { seasonsOf, sunDay } from '../../solar/day';
import { MAX_YEAR, MIN_YEAR, isIsoDate, todayIn, wallClock, type LocalDay } from '../../solar/time';
import { Button, Field, LengthField, Segmented } from '../../ui/controls';
import { formatClock, formatDate, formatDuration, formatPercent } from '../../ui/format';
import { useStudio } from '../state';

const DETAILS = (Object.keys(DETAIL) as Detail[]).map((value) => ({
  value,
  label: DETAIL[value].label,
}));

export function DateFields() {
  const { room, view, setView } = useStudio();
  const year = Number(view.date.slice(0, 4));
  const seasons = seasonsOf(year, room.place.latitude);
  return (
    <>
      <div className="fields-date">
        <Field label="Date">
          {({ id }) => (
            <input
              id={id}
              type="date"
              value={view.date}
              min={`${MIN_YEAR}-01-01`}
              max={`${MAX_YEAR}-12-31`}
              onChange={(event) => {
                if (isIsoDate(event.target.value)) setView({ date: event.target.value });
              }}
            />
          )}
        </Field>
        <Button
          onClick={() => {
            setView({ date: todayIn(room.place.timeZone, Date.now()) });
          }}
        >
          Today
        </Button>
      </div>
      <div className="chips" role="group" aria-label="Jump to a season">
        {seasons.map((season) => (
          <button
            key={season.id}
            type="button"
            aria-pressed={season.date === view.date}
            title={formatDate(season.date)}
            onClick={() => {
              setView({ date: season.date });
            }}
          >
            {season.label}
          </button>
        ))}
      </div>
    </>
  );
}

const HEIGHTS = [
  { value: '0', label: 'Floor' },
  { value: '0.75', label: 'Desk' },
  { value: '1.1', label: 'Seated eyes' },
  { value: '1.6', label: 'Standing eyes' },
] as const;

export function HeightField({
  value,
  onChange,
}: {
  value: number;
  onChange: (height: number) => void;
}) {
  const { room } = useStudio();
  return (
    <>
      <LengthField
        label="Height to check"
        value={value}
        min={0}
        max={room.height}
        onChange={onChange}
      />
      <div className="chips" role="group" aria-label="Common heights">
        {HEIGHTS.map((preset) => (
          <button
            key={preset.value}
            type="button"
            aria-pressed={Math.abs(value - Number(preset.value)) < 0.005}
            onClick={() => {
              onChange(Number(preset.value));
            }}
          >
            {preset.label}
          </button>
        ))}
      </div>
    </>
  );
}

export function DetailField() {
  const { view, setView, units } = useStudio();
  const { cell, step } = DETAIL[view.detail];
  return (
    <div className="field">
      <span className="label">Detail</span>
      <Segmented
        label="Simulation detail"
        value={view.detail}
        options={DETAILS}
        onChange={(detail) => {
          setView({ detail });
        }}
      />
      <p className="field-hint">
        A point every{' '}
        {units === 'metric' ? `${cell * 100} cm` : `${Math.round(cell / 0.0254)} inches`}, checked
        every {step} minutes.
      </p>
    </div>
  );
}

export function SunlightPanel({
  day,
  spot,
  exposure,
}: {
  day: LocalDay;
  spot: SpotDay;
  exposure: DayExposure | null;
}) {
  const { room, view, setView } = useStudio();
  const sun = sunDay(day, room.place);
  const clock = (elapsed: number | null) =>
    elapsed === null ? 'none' : formatClock(wallClock(day, elapsed));
  const summary = exposure?.summary;
  return (
    <>
      <section className="spot-reading" aria-live="polite">
        <h2>Checked spot</h2>
        <p className="big">{spot.minutes < 0.5 ? 'No direct sun' : formatDuration(spot.minutes)}</p>
        <p>
          {spot.minutes < 0.5
            ? `None reaches this spot on ${formatDate(view.date)}.`
            : spot.periods.map((p) => `${formatClock(p.from)} to ${formatClock(p.to)}`).join(', ')}
        </p>
        <p className="field-hint">Drag the ring on the plan to check another spot.</p>
      </section>
      <section>
        <h2>When</h2>
        <DateFields />
        {sun.kind === 'normal' ? (
          <dl className="facts">
            <div>
              <dt>Sunrise</dt>
              <dd>{clock(sun.sunrise)}</dd>
            </div>
            <div>
              <dt>Highest</dt>
              <dd>
                {clock(sun.noon)}, {Math.round(sun.noonElevation)}°
              </dd>
            </div>
            <div>
              <dt>Sunset</dt>
              <dd>{clock(sun.sunset)}</dd>
            </div>
          </dl>
        ) : (
          <p className="notice">
            {sun.kind === 'midnight-sun'
              ? 'The sun does not set here on this date.'
              : 'The sun does not rise here on this date.'}
          </p>
        )}
        {day.change && (
          <p className="notice">
            Clocks go {day.change.by > 0 ? 'forward' : 'back'} by{' '}
            {formatDuration(Math.abs(day.change.by))} on this date.
          </p>
        )}
      </section>
      <section>
        <h2>Where</h2>
        <HeightField
          value={view.height}
          onChange={(height) => {
            setView({ height });
          }}
        />
        <DetailField />
      </section>
      {summary && (
        <section>
          <h2>Whole room, whole day</h2>
          <dl className="figures">
            <div>
              <dt>Room average</dt>
              <dd>{formatDuration(summary.average)}</dd>
            </div>
            <div>
              <dt>Sunniest point</dt>
              <dd>{formatDuration(summary.most)}</dd>
            </div>
            <div>
              <dt>Gets an hour or more</dt>
              <dd>{formatPercent(summary.overAnHour)} of the room</dd>
            </div>
            <div>
              <dt>Direct sun enters</dt>
              <dd>
                {summary.firstLight === null || summary.lastLight === null
                  ? 'never'
                  : `${formatClock(summary.firstLight)} to ${formatClock(summary.lastLight)}`}
              </dd>
            </div>
          </dl>
        </section>
      )}
      <p className="caveat">
        Estimates direct sun under a clear sky. Clouds, reflections and nearby buildings are not
        included, unless you set a skyline for a window.
      </p>
    </>
  );
}
