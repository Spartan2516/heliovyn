import { deleteDB, openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { Units } from './units';
import { SCHEMA_VERSION } from './file';
import type { Room } from './model';

export interface Preferences {
  /** Null until chosen or worked out from the browser's language. */
  units: Units | null;
  /** The room to open next time. */
  lastRoom: string | null;
}

export const DEFAULT_PREFERENCES: Preferences = { units: null, lastRoom: null };

interface Schema extends DBSchema {
  rooms: { key: string; value: { schemaVersion: number; id: string; room: Room } };
  preferences: { key: 'preferences'; value: Preferences };
}

const NAME = 'heliovyn';
/** Version of the object stores. Raise it, and add a case to `upgrade`, when they change. */
const DATABASE_VERSION = 1;

let connection: Promise<IDBPDatabase<Schema>> | null = null;

function open(): Promise<IDBPDatabase<Schema>> {
  connection ??= openDB<Schema>(NAME, DATABASE_VERSION, {
    upgrade(db, oldVersion) {
      if (oldVersion < 1) {
        db.createObjectStore('rooms', { keyPath: 'id' });
        db.createObjectStore('preferences');
      }
    },
    blocking: () => void closeStore(),
    terminated: () => {
      connection = null;
    },
  }).catch((error: unknown) => {
    connection = null;
    throw error;
  });
  return connection;
}

export async function closeStore(): Promise<void> {
  const open = connection;
  connection = null;
  (await open?.catch(() => null))?.close();
}

/**
 * Rooms saved by this version or an older one, most recently changed first. Records from a newer
 * version, left behind after a downgrade, are kept in storage but not shown.
 */
export async function loadRooms(): Promise<Room[]> {
  const records = await (await open()).getAll('rooms');
  return records
    .filter((record) => record.schemaVersion <= SCHEMA_VERSION)
    .map((record) => record.room)
    .sort((a, b) => b.updatedAt - a.updatedAt || a.name.localeCompare(b.name));
}

export async function saveRooms(rooms: Room[]): Promise<void> {
  const transaction = (await open()).transaction('rooms', 'readwrite');
  await Promise.all([
    ...rooms.map((room) =>
      transaction.store.put({ schemaVersion: SCHEMA_VERSION, id: room.id, room }),
    ),
    transaction.done,
  ]);
}

export async function deleteRoom(id: string): Promise<void> {
  await (await open()).delete('rooms', id);
}

export async function loadPreferences(): Promise<Preferences> {
  const saved = await (await open()).get('preferences', 'preferences');
  return { ...DEFAULT_PREFERENCES, ...saved };
}

export async function savePreferences(preferences: Preferences): Promise<void> {
  await (await open()).put('preferences', preferences, 'preferences');
}

export async function deleteEverything(): Promise<void> {
  await closeStore();
  await deleteDB(NAME);
}
