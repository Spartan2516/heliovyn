import {
  useCallback,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { PlanEditor } from '../editor/PlanEditor';
import { RoomView3D } from '../editor/RoomView3D';
import { sunVector } from '../geometry/coords';
import type { Placement } from '../placement/optimize';
import { EXAMPLES } from '../rooms/examples';
import type { Furniture, Room } from '../rooms/model';
import * as store from '../rooms/store';
import { localUnits, type Units } from '../rooms/units';
import { DETAIL } from '../simulation/exposure';
import { spotDay } from '../simulation/spot';
import { beamsAt } from '../simulation/steps';
import { sunAt, sunDay } from '../solar/day';
import { localDay, todayIn, wallClock } from '../solar/time';
import { IconButton, Segmented, TaskStatus } from '../ui/controls';
import { Icon, Logo } from '../ui/icons';
import { formatClock, formatDate } from '../ui/format';
import { Legend } from '../viz/Legend';
import { SunTrack } from '../viz/SunTrack';
import { scaleTop } from '../viz/palette';
import { AboutDialog } from './AboutDialog';
import { RoomsDialog } from './RoomsDialog';
import { lightOnly } from './light';
import { ComparePage } from './pages/ComparePage';
import { SeasonsPage } from './pages/SeasonsPage';
import { PlacementPanel } from './panels/PlacementPanel';
import { RoomPanel } from './panels/RoomPanel';
import { SunlightPanel } from './panels/SunlightPanel';
import { pieceFor, placementRequest } from './placement';
import {
  StudioContext,
  isExample,
  roomReducer,
  setupFor,
  type PlacementSetup,
  type Studio,
  type View,
} from './state';
import { useTask } from './useTask';

const TABS = [
  { id: 'room', label: 'Room' },
  { id: 'sunlight', label: 'Sunlight' },
  { id: 'placement', label: 'Placement' },
  { id: 'seasons', label: 'Seasons' },
  { id: 'compare', label: 'Compare' },
] as const;
type Tab = (typeof TABS)[number]['id'];

const tabFromHash = (): Tab =>
  TABS.find((tab) => location.hash === `#/${tab.id}`)?.id ?? 'sunlight';

export interface Start {
  room: Room;
  library: Room[];
  units: Units;
  storageWorks: boolean;
}

const exampleFor = (room: Room) => EXAMPLES.find((e) => e.room.id === room.id);

/** Mid-morning on the chosen day, or as near as the sun allows. */
function firstMoment(room: Room, date: string): number {
  const day = localDay(date, room.place.timeZone);
  return Math.round(sunDay(day, room.place).noon - 100);
}

export function App({ start }: { start: Start }) {
  const [state, dispatch] = useReducer(roomReducer, {
    room: start.room,
    past: [],
    future: [],
    selection: null,
  });
  const { room } = state;
  const [tab, setTab] = useState<Tab>(tabFromHash);
  const [units, setUnitsState] = useState(start.units);
  const [library, setLibrary] = useState(start.library);
  const [storageWorks, setStorageWorks] = useState(start.storageWorks);
  const [dialog, setDialog] = useState<'rooms' | 'about' | null>(null);
  const [view, setViewState] = useState<View>(() => {
    const date = todayIn(start.room.place.timeZone, Date.now());
    return {
      date,
      elapsed: firstMoment(start.room, date),
      height: 0.75,
      detail: 'standard',
      layer: 'moment',
      space: 'plan',
    };
  });
  const [setup, setSetupState] = useState<PlacementSetup>(() => setupFor(exampleFor(start.room)));
  /** Counts opened rooms, so that each one starts with a fresh view of the plan. */
  const [opened, setOpened] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [picked, setPicked] = useState(0);
  /** Where the piece was before a suggestion was used. */
  const [origin, setOrigin] = useState<Pick<Furniture, 'id' | 'x' | 'y' | 'rotation'> | null>(null);

  const setView = useCallback((change: Partial<View>) => {
    setViewState((v) => ({ ...v, ...change }));
  }, []);
  const setSetup = useCallback((change: Partial<PlacementSetup>) => {
    setSetupState((s) => ({ ...s, ...change }));
    setPicked(0);
    if (change.itemId) setOrigin(null);
  }, []);
  const edit = useCallback<Studio['edit']>((change, keep = false) => {
    dispatch({ type: 'edit', change, keep });
  }, []);

  useEffect(() => {
    const onHash = () => {
      setTab(tabFromHash());
      setOrigin(null);
      setPlaying(false);
    };
    window.addEventListener('hashchange', onHash);
    return () => {
      window.removeEventListener('hashchange', onHash);
    };
  }, []);

  // ---- Saving --------------------------------------------------------------------------------

  const latest = useRef(room);
  const saved = useRef(start.room);
  useEffect(() => {
    latest.current = room;
  });
  const save = useCallback(async () => {
    const current = latest.current;
    if (current === saved.current || isExample(current)) return;
    const stamped = { ...current, updatedAt: Date.now() };
    saved.current = current;
    setLibrary((rooms) => [stamped, ...rooms.filter((r) => r.id !== stamped.id)]);
    try {
      await store.saveRooms([stamped]);
      setStorageWorks(true);
    } catch {
      setStorageWorks(false);
    }
  }, []);
  useEffect(() => {
    const timer = setTimeout(() => void save(), 400);
    return () => {
      clearTimeout(timer);
    };
  }, [room, save]);
  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === 'hidden') void save();
    };
    document.addEventListener('visibilitychange', onHide);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
    };
  }, [save]);
  useEffect(() => {
    store.savePreferences({ units, lastRoom: room.id }).catch(() => {
      setStorageWorks(false);
    });
  }, [units, room.id]);

  const openRoom = useCallback(
    (next: Room) => {
      void save();
      // A room that was just made is not stored yet, so it must not count as saved.
      if (next.updatedAt > 0 || isExample(next)) saved.current = next;
      dispatch({ type: 'open', room: next });
      setOpened((n) => n + 1);
      setSetupState(setupFor(exampleFor(next)));
      setOrigin(null);
      setPicked(0);
      setPlaying(false);
      const date = todayIn(next.place.timeZone, Date.now());
      setView({ date, elapsed: firstMoment(next, date), layer: 'moment' });
    },
    [save, setView],
  );

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.altKey) return;
      if (event.target instanceof HTMLInputElement) return;
      const key = event.key.toLowerCase();
      if (key !== 'z' && key !== 'y') return;
      event.preventDefault();
      dispatch({ type: key === 'y' || event.shiftKey ? 'redo' : 'undo' });
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  // ---- Sunlight ------------------------------------------------------------------------------

  const day = useMemo(
    () => localDay(view.date, room.place.timeZone),
    [view.date, room.place.timeZone],
  );
  const elapsed = Math.min(view.elapsed, day.lengthMinutes - 1);
  const height = Math.min(view.height, room.height);
  const sun = useMemo(() => sunAt(day, room.place, elapsed), [day, room.place, elapsed]);
  const onStage = tab === 'room' || tab === 'sunlight' || tab === 'placement';
  const beams = useMemo(
    () =>
      sun.elevation > 0
        ? beamsAt(
            room,
            {
              elapsed,
              clock: 0,
              minutes: 0,
              elevation: sun.elevation,
              toSun: sunVector(sun.azimuth, sun.elevation, room.bearing),
            },
            height,
          )
        : [],
    [room, sun, elapsed, height],
  );
  const { windows, width, depth, bearing, place, wallThickness } = room;
  const spot = useMemo(
    () => spotDay(room, view.date, height, room.spot),
    // Moving furniture does not change the light, so only list what does.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [windows, width, depth, bearing, place, wallThickness, room.spot, view.date, height],
  );
  const { cell, step } = DETAIL[view.detail];
  const dayTask = useTask(
    'day',
    onStage ? { room: lightOnly(room), date: view.date, height, settings: { cell, step } } : null,
  );
  const exposure = dayTask.output;

  const lastDaylight = useMemo(() => sunDay(day, room.place), [day, room.place]);
  useEffect(() => {
    if (!playing) return;
    const from = lastDaylight.sunrise ?? 0;
    const to = lastDaylight.sunset ?? day.lengthMinutes - 1;
    const speed = Math.max(60, to - from) / 14_000;
    let previous = performance.now();
    let frame = requestAnimationFrame(function advance(now) {
      const passed = Math.min(100, now - previous) * speed;
      previous = now;
      setViewState((v) => {
        const next = v.elapsed + passed;
        return { ...v, elapsed: next > to || next < from ? from : next };
      });
      frame = requestAnimationFrame(advance);
    });
    return () => {
      cancelAnimationFrame(frame);
    };
  }, [playing, lastDaylight, day.lengthMinutes]);

  // ---- Placement -----------------------------------------------------------------------------

  const item = pieceFor(room, setup);
  const before = item && origin?.id === item.id ? { ...item, ...origin } : item;
  const request = tab === 'placement' ? placementRequest(room, before, setup, view) : null;
  const placeTask = useTask('place', request, 150);
  const plan = request ? placeTask.output : null;
  const apply = (target: Placement) => {
    if (!item) return;
    setOrigin((o) =>
      o?.id === item.id ? o : { id: item.id, x: item.x, y: item.y, rotation: item.rotation },
    );
    edit((r) => ({
      ...r,
      furniture: r.furniture.map((f) =>
        f.id === item.id ? { ...f, x: target.x, y: target.y, rotation: target.rotation } : f,
      ),
    }));
  };

  // ---- Layout --------------------------------------------------------------------------------

  const studio: Studio = {
    ...state,
    dispatch,
    edit,
    units,
    setUnits: setUnitsState,
    view,
    setView,
    setup,
    setSetup,
    library,
    openRoom,
  };
  const placing = tab === 'placement';
  const showHeat = placing ? plan !== null : view.layer === 'day';
  const grid = placing ? plan?.grid : exposure?.grid;
  const top = scaleTop(grid ? grid.minutes.reduce((a, b) => Math.max(a, b), 0) : 60);
  const heat = useMemo(() => (showHeat && grid ? { grid, top } : null), [showHeat, grid, top]);
  const clock = formatClock(wallClock(day, elapsed));
  const toolbar: ReactNode = !placing && (
    <>
      <Segmented
        label="View"
        value={view.space}
        options={[
          { value: 'plan', label: 'Plan' },
          { value: '3d', label: '3D' },
        ]}
        onChange={(space) => {
          setView({ space });
        }}
      />
      {view.space === 'plan' && (
        <Segmented
          label="Sunlight shown"
          value={view.layer}
          options={[
            { value: 'moment', label: 'Right now' },
            { value: 'day', label: 'Whole day' },
          ]}
          onChange={(layer) => {
            setView({ layer });
            if (layer === 'day') setPlaying(false);
          }}
        />
      )}
    </>
  );

  return (
    <StudioContext value={studio}>
      <a
        className="skip"
        href="#main"
        onClick={(event) => {
          event.preventDefault();
          document.getElementById('main')?.focus();
        }}
      >
        Skip to content
      </a>
      <header className="top">
        <a className="brand" href="#/sunlight" aria-label="Heliovyn, design around the sun">
          <Logo />
          <span>Heliovyn</span>
        </a>
        <nav aria-label="Main">
          {TABS.map(({ id, label }) => (
            <a key={id} href={`#/${id}`} aria-current={tab === id ? 'page' : undefined}>
              {label}
            </a>
          ))}
        </nav>
        <div className="top-end">
          <button
            type="button"
            className="room-button"
            onClick={() => {
              setDialog('rooms');
            }}
          >
            <span className="sr-only">Rooms. Open now: </span>
            <span>{room.name}</span>
            <Icon name="chevron" size={16} />
          </button>
          <button
            type="button"
            className="help"
            onClick={() => {
              setDialog('about');
            }}
          >
            Help
          </button>
        </div>
      </header>

      {!storageWorks && (
        <p className="banner" role="alert">
          This browser is not letting Heliovyn save. Your changes will be lost when you close the
          page, so export rooms you want to keep.
        </p>
      )}

      {onStage ? (
        <main id="main" tabIndex={-1} className="studio">
          <h1 className="sr-only">
            {room.name}: {TABS.find((t) => t.id === tab)?.label}
          </h1>
          <div className="stage">
            <div className="stage-bar">
              <IconButton
                icon="undo"
                label="Undo"
                disabled={!state.past.length}
                onClick={() => {
                  dispatch({ type: 'undo' });
                }}
              />
              <IconButton
                icon="redo"
                label="Redo"
                disabled={!state.future.length}
                onClick={() => {
                  dispatch({ type: 'redo' });
                }}
              />
              <p className="saved" role="status">
                {isExample(room) ? (
                  <>
                    Example room{' '}
                    <button
                      type="button"
                      className="link"
                      onClick={() => {
                        edit((r) => r);
                      }}
                    >
                      Save a copy
                    </button>
                  </>
                ) : storageWorks ? (
                  'Saved on this device'
                ) : (
                  'Not saved'
                )}
              </p>
            </div>
            {view.space === '3d' && !placing ? (
              <RoomView3D sun={sun} toolbar={toolbar} />
            ) : (
              <PlanEditor
                key={opened}
                {...{ day, sun, beams, heat, toolbar }}
                spotMinutes={tab === 'sunlight' ? spot.minutes : null}
                {...(plan &&
                  item && {
                    placements: { list: plan.best, item, active: picked, pick: setPicked },
                  })}
              />
            )}
            <div className="stage-status">
              {!placing && <TaskStatus state={dayTask} what="simulating the day" />}
            </div>
            <div className="time">
              {heat ? (
                <div className="time-legend">
                  <Legend
                    top={heat.top}
                    caption={
                      placing
                        ? 'Direct sun during your hours'
                        : `Direct sun on ${formatDate(view.date)}`
                    }
                  />
                </div>
              ) : (
                <>
                  <div className="time-now">
                    <button
                      type="button"
                      className="play"
                      aria-label={playing ? 'Pause' : 'Play the day from sunrise to sunset'}
                      disabled={lastDaylight.kind === 'polar-night'}
                      onClick={() => {
                        setPlaying(!playing);
                      }}
                    >
                      <Icon name={playing ? 'pause' : 'play'} size={20} />
                    </button>
                    <p>
                      <strong>{clock}</strong>
                      <span>
                        {sun.elevation > 0
                          ? `Sun ${Math.round(sun.elevation)}° high`
                          : 'Sun is down'}
                      </span>
                    </p>
                  </div>
                  <SunTrack
                    day={day}
                    place={room.place}
                    elapsed={elapsed}
                    periods={spot.periods}
                    onChange={(next) => {
                      setPlaying(false);
                      setView({ elapsed: next });
                    }}
                  />
                </>
              )}
            </div>
          </div>
          <aside className="panel" aria-label={TABS.find((t) => t.id === tab)?.label}>
            {tab === 'room' && <RoomPanel />}
            {tab === 'sunlight' && <SunlightPanel day={day} spot={spot} exposure={exposure} />}
            {tab === 'placement' && (
              <PlacementPanel
                task={placeTask}
                plan={plan}
                request={request}
                active={picked}
                onPick={setPicked}
                onApply={apply}
                moved={origin !== null && origin.id === item?.id}
                onRestart={() => {
                  setOrigin(null);
                }}
              />
            )}
          </aside>
        </main>
      ) : (
        <main id="main" tabIndex={-1}>
          {tab === 'seasons' ? (
            <SeasonsPage
              onSetGoal={() => {
                location.hash = '#/placement';
              }}
            />
          ) : (
            <ComparePage />
          )}
        </main>
      )}

      {dialog === 'about' && (
        <AboutDialog
          onClose={() => {
            setDialog(null);
          }}
        />
      )}
      {dialog === 'rooms' && (
        <RoomsDialog
          onClose={() => {
            setDialog(null);
          }}
          onAdd={async (rooms) => {
            const now = Date.now();
            const stamped = rooms.map((r) => ({ ...r, updatedAt: now }));
            await store.saveRooms(stamped);
            setLibrary((current) => [...stamped, ...current]);
          }}
          onDelete={async (id) => {
            await store.deleteRoom(id);
            setLibrary((current) => current.filter((r) => r.id !== id));
            const [example] = EXAMPLES;
            if (id === latest.current.id && example) {
              // Nothing is left to save, so do not let the pending save bring the room back.
              saved.current = latest.current;
              openRoom(example.room);
            }
          }}
          onDeleteAll={async () => {
            await store.deleteEverything();
            setLibrary([]);
            setUnitsState(localUnits());
            const [example] = EXAMPLES;
            saved.current = latest.current;
            if (example) openRoom(example.room);
          }}
        />
      )}
    </StudioContext>
  );
}
