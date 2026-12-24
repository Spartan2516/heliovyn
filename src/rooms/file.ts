import { isTimeZone } from '../solar/time';
import {
  FURNITURE_KINDS,
  LIMITS,
  WALLS,
  newId,
  tidyRoom,
  type Furniture,
  type Room,
  type RoomWindow,
  type Rotation,
  type Zone,
} from './model';

/** Version of the room format, used both in exported files and in local storage. */
export const SCHEMA_VERSION = 1;
export const MAX_FILE_BYTES = 2_000_000;
export const MAX_ROOMS_PER_FILE = 200;

/** A problem with a file that is worth explaining to the person who opened it. */
export class RoomFileError extends Error {}

export function exportRooms(rooms: Room[], now: Date): string {
  return `${JSON.stringify(
    { app: 'heliovyn', schemaVersion: SCHEMA_VERSION, exportedAt: now.toISOString(), rooms },
    null,
    2,
  )}\n`;
}

export function exportName(rooms: Room[], now: Date): string {
  const single = rooms.length === 1 ? rooms[0]?.name : undefined;
  const slug = (single ?? 'rooms')
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/gi, '-')
    .replace(/^-|-$/g, '')
    .toLowerCase();
  return `heliovyn-${slug || 'room'}-${now.toISOString().slice(0, 10)}.json`;
}

type Json = Record<string, unknown>;

function object(value: unknown, where: string): Json {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new RoomFileError(`${where} is missing or is not valid.`);
  }
  return value as Json;
}

function number(source: Json, key: string, where: string, low = -1e6, high = 1e6): number {
  const value = source[key];
  if (typeof value !== 'number' || !Number.isFinite(value) || value < low || value > high) {
    throw new RoomFileError(`${where} has an invalid “${key}”.`);
  }
  return value;
}

function text(source: Json, key: string, where: string): string {
  const value = source[key];
  if (typeof value !== 'string') throw new RoomFileError(`${where} has an invalid “${key}”.`);
  return value.trim().slice(0, LIMITS.name) || 'Untitled';
}

function list<T>(
  source: Json,
  key: string,
  most: number,
  where: string,
  read: (item: Json, where: string) => T,
): T[] {
  const value = source[key];
  if (!Array.isArray(value) || value.length > most) {
    throw new RoomFileError(`${where} has an invalid list of ${key}.`);
  }
  return value.map((item, i) => {
    const label = `${where}, ${key} ${i + 1}`;
    return read(object(item, label), label);
  });
}

function oneOf<T>(source: Json, key: string, allowed: readonly T[], where: string): T {
  const found = allowed.find((option) => option === source[key]);
  if (found === undefined) throw new RoomFileError(`${where} has an invalid “${key}”.`);
  return found;
}

const readWindow = (w: Json, where: string): RoomWindow => ({
  id: newId(),
  wall: oneOf(w, 'wall', WALLS, where),
  offset: number(w, 'offset', where),
  width: number(w, 'width', where, 0),
  height: number(w, 'height', where, 0),
  sill: number(w, 'sill', where, 0),
  skyline: number(w, 'skyline', where, 0, 90),
});

const readFurniture = (f: Json, where: string): Furniture => ({
  id: newId(),
  kind: oneOf(f, 'kind', FURNITURE_KINDS, where),
  name: text(f, 'name', where),
  x: number(f, 'x', where),
  y: number(f, 'y', where),
  width: number(f, 'width', where, 0),
  depth: number(f, 'depth', where, 0),
  height: number(f, 'height', where, 0),
  rotation: oneOf<Rotation>(f, 'rotation', [0, 90, 180, 270], where),
});

const readZone = (z: Json, where: string): Zone => ({
  id: newId(),
  name: text(z, 'name', where),
  x: number(z, 'x', where),
  y: number(z, 'y', where),
  width: number(z, 'width', where, 0),
  depth: number(z, 'depth', where, 0),
});

/** Checks untrusted data field by field. Unknown fields are dropped and ids are always replaced. */
export function readRoom(value: unknown, where = 'The room'): Room {
  const source = object(value, where);
  const place = object(source['place'], `${where}: location`);
  const spot = object(source['spot'], `${where}: checked spot`);
  const timeZone = place['timeZone'];
  if (typeof timeZone !== 'string' || !isTimeZone(timeZone)) {
    throw new RoomFileError(`${where} has a time zone this browser does not know.`);
  }
  return tidyRoom({
    id: newId(),
    name: text(source, 'name', where),
    width: number(source, 'width', where, 0),
    depth: number(source, 'depth', where, 0),
    height: number(source, 'height', where, 0),
    wallThickness: number(source, 'wallThickness', where, 0),
    bearing: number(source, 'bearing', where),
    place: {
      name: text(place, 'name', where),
      latitude: number(place, 'latitude', where, -90, 90),
      longitude: number(place, 'longitude', where, -180, 180),
      timeZone,
    },
    windows: list(source, 'windows', LIMITS.windows, where, readWindow),
    furniture: list(source, 'furniture', LIMITS.furniture, where, readFurniture),
    zones: list(source, 'zones', LIMITS.zones, where, readZone),
    spot: { x: number(spot, 'x', where), y: number(spot, 'y', where) },
    updatedAt: 0,
  });
}

export function importRooms(json: string): Room[] {
  if (json.length > MAX_FILE_BYTES) throw new RoomFileError('This file is too large.');
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    throw new RoomFileError('This file is not a Heliovyn room file.');
  }
  if (typeof parsed !== 'object' || parsed === null || (parsed as Json)['app'] !== 'heliovyn') {
    throw new RoomFileError('This file is not a Heliovyn room file.');
  }
  const file = parsed as Json;
  const version = file['schemaVersion'];
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) {
    throw new RoomFileError('This file does not say which version it was made with.');
  }
  if (version > SCHEMA_VERSION) {
    throw new RoomFileError('This file was made with a newer version of Heliovyn.');
  }
  const rooms = file['rooms'];
  if (!Array.isArray(rooms) || rooms.length === 0) {
    throw new RoomFileError('There are no rooms in this file.');
  }
  if (rooms.length > MAX_ROOMS_PER_FILE) {
    throw new RoomFileError(`A file can hold at most ${MAX_ROOMS_PER_FILE} rooms.`);
  }
  return rooms.map((room, i) => readRoom(room, `Room ${i + 1}`));
}
