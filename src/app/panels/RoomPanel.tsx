import type { ReactNode } from 'react';
import { compassName, wallBearing } from '../../geometry/coords';
import {
  FURNITURE_KINDS,
  FURNITURE_TYPES,
  LIMITS,
  WALLS,
  newFurniture,
  newId,
  newWindow,
  wallLength,
  type Room,
  type RoomWindow,
  type Zone,
} from '../../rooms/model';
import { formatLength } from '../../rooms/units';
import { Button, LengthField, NumberField, SelectField, TextField } from '../../ui/controls';
import { Icon } from '../../ui/icons';
import { useStudio, type Selection } from '../state';
import { Dial } from './Dial';
import { FurnitureFields } from './ItemFields';
import { PlacePicker } from './PlacePicker';

export function RoomPanel() {
  const { room, edit, dispatch, units } = useStudio();
  const set = (change: Partial<Room>) => {
    edit((r) => ({ ...r, ...change }));
  };
  /** Adds an item and selects it. */
  const add = (type: 'window' | 'furniture' | 'zone', id: string, change: (r: Room) => Room) => {
    edit(change);
    dispatch({ type: 'select', selection: { type, id } });
  };
  const [low, high] = LIMITS.roomSide;
  return (
    <>
      <section>
        <h2>Room</h2>
        <TextField
          label="Name"
          value={room.name}
          onChange={(name) => {
            set({ name });
          }}
        />
        <div className="fields-3">
          <LengthField
            label="Width"
            value={room.width}
            min={low}
            max={high}
            onChange={(width) => {
              set({ width });
            }}
          />
          <LengthField
            label="Length"
            value={room.depth}
            min={low}
            max={high}
            onChange={(depth) => {
              set({ depth });
            }}
          />
          <LengthField
            label="Ceiling"
            value={room.height}
            min={LIMITS.roomHeight[0]}
            max={LIMITS.roomHeight[1]}
            onChange={(height) => {
              set({ height });
            }}
          />
        </div>
      </section>

      <section>
        <h2>Location and direction</h2>
        <PlacePicker />
        <div className="direction">
          <Dial />
          <div>
            <NumberField
              label="Top wall faces"
              value={Math.round(room.bearing) % 360}
              suffix="°"
              min={0}
              max={360}
              hint={`That is ${compassName(room.bearing)}, from true north.`}
              onChange={(bearing) => {
                set({ bearing });
              }}
            />
          </div>
        </div>
      </section>

      <section>
        <header>
          <h2>Windows</h2>
          <Button
            icon="plus"
            look="quiet"
            disabled={room.windows.length >= LIMITS.windows}
            onClick={() => {
              const next = newWindow(room);
              add('window', next.id, (r) => ({ ...r, windows: [...r.windows, next] }));
            }}
          >
            Add window
          </Button>
        </header>
        {room.windows.length === 0 && <p className="empty">Add a window to let the sun in.</p>}
        {room.windows.map((w, i) => (
          <Item
            key={w.id}
            selection={{ type: 'window', id: w.id }}
            title={`Window ${i + 1}`}
            detail={`${formatLength(w.width, units)}, faces ${compassName(wallBearing(w.wall, room.bearing))}`}
          >
            <WindowFields window={w} />
          </Item>
        ))}
      </section>

      <section>
        <header>
          <h2>Furniture</h2>
          <label className="add-select">
            <Icon name="plus" size={16} />
            <span aria-hidden="true">Add</span>
            <select
              aria-label="Add furniture"
              value=""
              disabled={room.furniture.length >= LIMITS.furniture}
              onChange={(event) => {
                const kind = FURNITURE_KINDS.find((k) => k === event.target.value);
                if (!kind) return;
                const next = newFurniture(kind, room);
                add('furniture', next.id, (r) => ({ ...r, furniture: [...r.furniture, next] }));
              }}
            >
              <option value="" disabled>
                Choose a piece
              </option>
              {FURNITURE_KINDS.map((kind) => (
                <option key={kind} value={kind}>
                  {FURNITURE_TYPES[kind].label}
                </option>
              ))}
            </select>
          </label>
        </header>
        {room.furniture.length === 0 && <p className="empty">Nothing here yet.</p>}
        {room.furniture.map((item) => (
          <Item
            key={item.id}
            selection={{ type: 'furniture', id: item.id }}
            title={item.name}
            detail={`${formatLength(item.width, units)} × ${formatLength(item.depth, units)}`}
          >
            <FurnitureFields item={item} />
          </Item>
        ))}
      </section>

      <section>
        <header>
          <h2>Blocked areas</h2>
          <Button
            icon="plus"
            look="quiet"
            disabled={room.zones.length >= LIMITS.zones}
            onClick={() => {
              const zone = {
                id: newId(),
                name: 'Door swing',
                x: 0,
                y: room.depth - 0.9,
                width: 0.9,
                depth: 0.9,
              };
              add('zone', zone.id, (r) => ({ ...r, zones: [...r.zones, zone] }));
            }}
          >
            Add area
          </Button>
        </header>
        {room.zones.length === 0 && (
          <p className="empty">Mark doors, radiators or walkways where furniture cannot go.</p>
        )}
        {room.zones.map((zone) => (
          <Item
            key={zone.id}
            selection={{ type: 'zone', id: zone.id }}
            title={zone.name}
            detail={`${formatLength(zone.width, units)} × ${formatLength(zone.depth, units)}`}
          >
            <ZoneFields zone={zone} />
          </Item>
        ))}
      </section>
    </>
  );
}

function Item({
  selection,
  title,
  detail,
  children,
}: {
  selection: NonNullable<Selection>;
  title: string;
  detail: string;
  children: ReactNode;
}) {
  const { selection: selected, dispatch } = useStudio();
  const open = selected?.id === selection.id;
  return (
    <div className={`entry ${open ? 'open' : ''}`}>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => {
          dispatch({ type: 'select', selection: open ? null : selection });
        }}
      >
        <span>{title}</span>
        <small>{detail}</small>
        <Icon name="chevron" size={16} />
      </button>
      {open && <div className="list-fields">{children}</div>}
    </div>
  );
}

const WALL_LABEL = { top: 'Top', right: 'Right', bottom: 'Bottom', left: 'Left' } as const;

function WindowFields({ window: w }: { window: RoomWindow }) {
  const { room, edit } = useStudio();
  const change = (next: Partial<RoomWindow>) => {
    edit((r) => ({ ...r, windows: r.windows.map((o) => (o.id === w.id ? { ...o, ...next } : o)) }));
  };
  const length = wallLength(room, w.wall);
  return (
    <>
      <div className="fields-2">
        <SelectField
          label="Wall"
          value={w.wall}
          options={WALLS.map((value) => ({
            value,
            label: `${WALL_LABEL[value]} (${compassName(wallBearing(value, room.bearing))})`,
          }))}
          onChange={(wall) => {
            change({ wall });
          }}
        />
        <LengthField
          label={w.wall === 'top' || w.wall === 'bottom' ? 'From the left' : 'From the top'}
          value={w.offset}
          min={0}
          max={length - w.width}
          onChange={(offset) => {
            change({ offset });
          }}
        />
      </div>
      <div className="fields-3">
        <LengthField
          label="Width"
          value={w.width}
          min={LIMITS.windowWidth[0]}
          max={length}
          onChange={(width) => {
            change({ width });
          }}
        />
        <LengthField
          label="Height"
          value={w.height}
          min={LIMITS.windowHeight[0]}
          max={room.height}
          onChange={(height) => {
            change({ height });
          }}
        />
        <LengthField
          label="Sill height"
          value={w.sill}
          min={0}
          max={room.height - w.height}
          onChange={(sill) => {
            change({ sill });
          }}
        />
      </div>
      <NumberField
        label="Sun hidden below"
        value={w.skyline}
        suffix="°"
        min={LIMITS.skyline[0]}
        max={LIMITS.skyline[1]}
        hint="Use this if buildings or trees block the low sun. A fist at arm’s length covers about 10°."
        onChange={(skyline) => {
          change({ skyline });
        }}
      />
      <LengthField
        label="Wall thickness, all walls"
        value={room.wallThickness}
        min={LIMITS.wallThickness[0]}
        max={LIMITS.wallThickness[1]}
        onChange={(wallThickness) => {
          edit((r) => ({ ...r, wallThickness }));
        }}
      />
      <div className="row">
        <Button
          icon="trash"
          onClick={() => {
            edit((r) => ({ ...r, windows: r.windows.filter((o) => o.id !== w.id) }));
          }}
        >
          Remove
        </Button>
      </div>
    </>
  );
}

function ZoneFields({ zone }: { zone: Zone }) {
  const { room, edit } = useStudio();
  const change = (next: Partial<Zone>) => {
    edit((r) => ({ ...r, zones: r.zones.map((o) => (o.id === zone.id ? { ...o, ...next } : o)) }));
  };
  return (
    <>
      <TextField
        label="Name"
        value={zone.name}
        onChange={(name) => {
          change({ name });
        }}
      />
      <div className="fields-2">
        <LengthField
          label="Width"
          value={zone.width}
          min={LIMITS.zoneSide[0]}
          max={room.width}
          onChange={(width) => {
            change({ width });
          }}
        />
        <LengthField
          label="Length"
          value={zone.depth}
          min={LIMITS.zoneSide[0]}
          max={room.depth}
          onChange={(depth) => {
            change({ depth });
          }}
        />
      </div>
      <div className="row">
        <Button
          icon="trash"
          onClick={() => {
            edit((r) => ({ ...r, zones: r.zones.filter((o) => o.id !== zone.id) }));
          }}
        >
          Remove
        </Button>
      </div>
    </>
  );
}
