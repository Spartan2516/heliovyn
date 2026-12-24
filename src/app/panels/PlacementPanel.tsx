import type { Furniture } from '../../rooms/model';
import type { Placement, Plan, Request } from '../../placement/optimize';
import { explain } from '../../placement/explain';
import { Button, Check, LengthField, SelectField, TaskStatus } from '../../ui/controls';
import { IconButton } from '../../ui/controls';
import { formatDuration } from '../../ui/format';
import { GOALS, goalOf, pieceFor, validHours, type GoalId } from '../placement';
import { useStudio } from '../state';
import type { TaskState } from '../useTask';
import { FurnitureSize } from './ItemFields';
import { DateFields, DetailField, HeightField } from './SunlightPanel';

const pad = (n: number) => String(n).padStart(2, '0');
const toInput = (minutes: number) => `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;
const fromInput = (text: string) => {
  const [h, m] = text.split(':').map(Number);
  return h === undefined || m === undefined || Number.isNaN(h + m) ? null : h * 60 + m;
};

export function PlacementPanel({
  task,
  plan,
  request,
  active,
  onPick,
  onApply,
  moved,
  onRestart,
}: {
  task: TaskState<Plan>;
  plan: Plan | null;
  request: Request | null;
  active: number;
  onPick: (i: number) => void;
  onApply: (place: Placement) => void;
  /** True once a suggestion has been used, so results still compare with the old position. */
  moved: boolean;
  onRestart: () => void;
}) {
  const { room, setup, setSetup } = useStudio();
  const item = pieceFor(room, setup);
  if (!item) {
    return (
      <section>
        <h2>Find the best place</h2>
        <p className="empty">Add a piece of furniture under Room first.</p>
      </section>
    );
  }
  return (
    <>
      <section>
        <h2>Find the best place</h2>
        <SelectField
          label="Piece to place"
          value={item.id}
          options={room.furniture.map((f) => ({ value: f.id, label: f.name }))}
          onChange={(itemId) => {
            setSetup({ itemId });
          }}
        />
        <SelectField<GoalId>
          label="Goal"
          value={goalOf(setup)}
          options={(Object.keys(GOALS) as GoalId[]).map((value) => ({
            value,
            label: GOALS[value].label,
          }))}
          onChange={(id) => {
            const { aim, hours } = GOALS[id];
            // Leaving a preset for plain "most sun" needs different hours, or it would stay put.
            const leaving = id === 'seek' && goalOf(setup) !== 'seek' && setup.aim === 'seek';
            setSetup({
              aim,
              ...(hours && { hours: [hours] }),
              ...(leaving && { hours: [{ from: 540, to: 1020 }] }),
            });
          }}
        />
        <HoursFields />
      </section>

      <Results {...{ task, plan, request, active, onPick, onApply, moved, onRestart, item }} />

      <section>
        <h2>Rules</h2>
        <Check
          label="Keep it against a wall"
          checked={setup.rules.againstWall}
          onChange={(againstWall) => {
            setSetup({ rules: { ...setup.rules, againstWall } });
          }}
        />
        <Check
          label="Do not block windows"
          checked={setup.rules.keepWindowsClear}
          onChange={(keepWindowsClear) => {
            setSetup({ rules: { ...setup.rules, keepWindowsClear } });
          }}
        />
        <Check
          label="May be turned"
          checked={setup.rules.mayTurn}
          onChange={(mayTurn) => {
            setSetup({ rules: { ...setup.rules, mayTurn } });
          }}
        />
        <LengthField
          label="Space around other furniture"
          value={setup.rules.gap}
          min={0}
          max={2}
          onChange={(gap) => {
            setSetup({ rules: { ...setup.rules, gap } });
          }}
        />
      </section>

      <section>
        <h2>Size and height</h2>
        <FurnitureSize item={item} />
        <HeightField
          value={setup.height}
          onChange={(height) => {
            setSetup({ height });
          }}
        />
      </section>

      <section>
        <h2>Time of year</h2>
        <Check
          label="Plan for the whole year"
          checked={setup.yearRound}
          onChange={(yearRound) => {
            setSetup({ yearRound });
          }}
        />
        {setup.yearRound ? (
          <p className="field-hint">Averages one date from each season.</p>
        ) : (
          <DateFields />
        )}
        <DetailField />
      </section>
    </>
  );
}

function HoursFields() {
  const { setup, setSetup } = useStudio();
  const change = (i: number, next: { from?: number; to?: number }) => {
    setSetup({ hours: setup.hours.map((h, j) => (i === j ? { ...h, ...next } : h)) });
  };
  return (
    <div className="field">
      <span className="label">Hours that matter</span>
      {setup.hours.map((h, i) => (
        <div className="hours" key={i}>
          {(['from', 'to'] as const).map((end) => (
            <input
              key={end}
              type="time"
              step={300}
              aria-label={`${end === 'from' ? 'Start' : 'End'} of period ${i + 1}`}
              aria-invalid={h.to <= h.from || undefined}
              value={toInput(h[end])}
              onChange={(event) => {
                const minutes = fromInput(event.target.value);
                if (minutes !== null) change(i, { [end]: minutes });
              }}
            />
          ))}
          <IconButton
            icon="close"
            label={`Remove period ${i + 1}`}
            disabled={setup.hours.length === 1}
            onClick={() => {
              setSetup({ hours: setup.hours.filter((_, j) => j !== i) });
            }}
          />
        </div>
      ))}
      {!validHours(setup.hours) && (
        <p className="field-error" role="alert">
          Each period must end after it starts.
        </p>
      )}
      {setup.hours.length < 4 && (
        <Button
          look="quiet"
          icon="plus"
          onClick={() => {
            const from = Math.min(1320, Math.max(...setup.hours.map((h) => h.to)) + 60);
            setSetup({ hours: [...setup.hours, { from, to: Math.min(1439, from + 120) }] });
          }}
        >
          Add period
        </Button>
      )}
    </div>
  );
}

function Results({
  task,
  plan,
  request,
  active,
  onPick,
  onApply,
  moved,
  onRestart,
  item,
}: Parameters<typeof PlacementPanel>[0] & { item: Furniture }) {
  if (!request) return null;
  if (!plan) return <TaskStatus state={task} what="comparing positions" />;
  const { best, current } = plan;
  const dates = request.dates.length;
  const per = dates > 1 ? ' a day on average' : '';
  return (
    <section aria-label="Suggested places">
      <h2>Suggested places</h2>
      <TaskStatus state={task} what="comparing positions" />
      {best.length === 0 ? (
        <p className="notice">
          No position follows all the rules. Try allowing it away from walls, reducing the space
          around furniture, or making it smaller.
        </p>
      ) : (
        <ol className="places">
          {best.map((place, i) => {
            const here =
              Math.hypot(place.x - item.x, place.y - item.y) < 0.02 &&
              place.rotation === item.rotation;
            return (
              <li key={i} className={i === active ? 'active' : ''}>
                <button
                  type="button"
                  aria-pressed={i === active}
                  onClick={() => {
                    onPick(i);
                  }}
                >
                  <span className="rank">{i + 1}</span>
                  <span>
                    {place.minutes < 0.5
                      ? 'No direct sun'
                      : `${formatDuration(place.minutes)} of sun${per}`}
                  </span>
                  <small>Score {Math.round(place.score)}</small>
                </button>
                {i === active && (
                  <div className="place-detail">
                    <ul>
                      {explain(place, plan, request.goal, dates).map((line) => (
                        <li key={line}>{line}</li>
                      ))}
                    </ul>
                    <Button
                      look="solid"
                      disabled={here}
                      onClick={() => {
                        onApply(place);
                      }}
                    >
                      {here ? 'It is here now' : 'Move it here'}
                    </Button>
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      )}
      {current && (
        <p className="current">
          <strong>{moved ? 'Where it was:' : 'Where it is now:'}</strong>{' '}
          {current.minutes < 0.5
            ? 'no direct sun'
            : `${formatDuration(current.minutes)} of sun${per}`}
          , score {Math.round(current.score)}.
          {plan.currentIssue && ` By your rules, ${plan.currentIssue}.`}
        </p>
      )}
      {moved && (
        <Button look="quiet" onClick={onRestart}>
          Compare from the new place
        </Button>
      )}
      <p className="field-hint">
        Best of {plan.compared.toLocaleString()} sampled positions, not a guaranteed optimum. Scores
        only compare places within this search.
      </p>
    </section>
  );
}
