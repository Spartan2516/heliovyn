import { useRef, useState } from 'react';
import { EXAMPLES } from '../rooms/examples';
import { MAX_FILE_BYTES, RoomFileError, exportName, exportRooms, importRooms } from '../rooms/file';
import { blankRoom, duplicateRoom, type Room } from '../rooms/model';
import { formatLength } from '../rooms/units';
import { Button, Dialog, IconButton } from '../ui/controls';
import { isExample, useStudio } from './state';

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 10_000);
}

export function RoomsDialog({
  onClose,
  onAdd,
  onDelete,
  onDeleteAll,
}: {
  onClose: () => void;
  onAdd: (rooms: Room[]) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onDeleteAll: () => Promise<void>;
}) {
  const { room, library, openRoom, units } = useStudio();
  const file = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState<{ text: string; bad: boolean } | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);
  const own =
    isExample(room) || library.some((r) => r.id === room.id) ? library : [room, ...library];
  const say = (text: string, bad = false) => {
    setMessage({ text, bad });
  };
  const attempt = (work: Promise<void>, done: string) => {
    work.then(
      () => {
        say(done);
      },
      () => {
        say('That did not work. This browser may be blocking storage.', true);
      },
    );
  };
  const open = (next: Room) => {
    openRoom(next);
    onClose();
  };
  const read = async (chosen: File) => {
    try {
      if (chosen.size > MAX_FILE_BYTES) throw new RoomFileError('This file is too large.');
      const rooms = importRooms(await chosen.text());
      await onAdd(rooms);
      say(rooms.length === 1 ? `Added “${rooms[0]?.name ?? ''}”.` : `Added ${rooms.length} rooms.`);
    } catch (error) {
      say(error instanceof RoomFileError ? error.message : 'This file could not be saved.', true);
    }
  };
  return (
    <Dialog title="Rooms" onClose={onClose}>
      <section>
        <header>
          <h3>My rooms</h3>
          <Button
            look="solid"
            icon="plus"
            onClick={() => {
              open(blankRoom(room.place));
            }}
          >
            New room
          </Button>
        </header>
        {own.length === 0 && (
          <p className="empty">Rooms you make or change are saved here, on this device only.</p>
        )}
        <ul className="rooms">
          {own.map((r) => (
            <li key={r.id}>
              <button
                type="button"
                className="room-open"
                onClick={() => {
                  open(r);
                }}
              >
                <span>{r.name}</span>
                <small>
                  {formatLength(r.width, units)} × {formatLength(r.depth, units)}, {r.place.name}
                  {r.id === room.id && ' · open now'}
                </small>
              </button>
              {confirming === r.id ? (
                <span className="confirm">
                  <Button
                    look="solid"
                    onClick={() => {
                      setConfirming(null);
                      attempt(onDelete(r.id), `Deleted “${r.name}”.`);
                    }}
                  >
                    Delete
                  </Button>
                  <Button
                    onClick={() => {
                      setConfirming(null);
                    }}
                  >
                    Keep
                  </Button>
                </span>
              ) : (
                <span className="confirm">
                  <IconButton
                    icon="copy"
                    label={`Duplicate ${r.name}`}
                    onClick={() => {
                      attempt(onAdd([duplicateRoom(r)]), `Duplicated “${r.name}”.`);
                    }}
                  />
                  <Button
                    look="quiet"
                    aria-label={`Export ${r.name}`}
                    onClick={() => {
                      download(exportName([r], new Date()), exportRooms([r], new Date()));
                    }}
                  >
                    Export
                  </Button>
                  <IconButton
                    icon="trash"
                    label={`Delete ${r.name}`}
                    onClick={() => {
                      setConfirming(r.id);
                    }}
                  />
                </span>
              )}
            </li>
          ))}
        </ul>
      </section>
      <section>
        <h3>Examples</h3>
        <ul className="rooms">
          {EXAMPLES.map(({ room: r, blurb }) => (
            <li key={r.id}>
              <button
                type="button"
                className="room-open"
                onClick={() => {
                  open(r);
                }}
              >
                <span>{r.name}</span>
                <small>{blurb}</small>
              </button>
            </li>
          ))}
        </ul>
      </section>
      <section>
        <h3>Move or remove your data</h3>
        <div className="row">
          <Button onClick={() => file.current?.click()}>Import a file</Button>
          <input
            ref={file}
            type="file"
            accept=".json,application/json"
            hidden
            aria-label="Room file"
            onChange={(event) => {
              const chosen = event.target.files?.[0];
              event.target.value = '';
              if (chosen) void read(chosen);
            }}
          />
          <Button
            disabled={own.length === 0}
            onClick={() => {
              download(exportName(own, new Date()), exportRooms(own, new Date()));
            }}
          >
            Export all
          </Button>
          {confirming === 'all' ? (
            <>
              <Button
                look="solid"
                onClick={() => {
                  setConfirming(null);
                  attempt(onDeleteAll(), 'All local data was deleted.');
                }}
              >
                Delete everything
              </Button>
              <Button
                onClick={() => {
                  setConfirming(null);
                }}
              >
                Keep
              </Button>
            </>
          ) : (
            <Button
              icon="trash"
              onClick={() => {
                setConfirming('all');
              }}
            >
              Delete all data
            </Button>
          )}
        </div>
        {confirming === 'all' && (
          <p className="field-hint">
            This removes every saved room and your settings from this browser. It cannot be undone.
          </p>
        )}
        {message && (
          <p role="status" className={message.bad ? 'field-error' : 'field-hint'}>
            {message.text}
          </p>
        )}
      </section>
    </Dialog>
  );
}
