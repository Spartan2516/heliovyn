import type { Room } from '../rooms/model';

/**
 * The room without the parts that do not affect sunlight, so that moving furniture or renaming the
 * room does not repeat the simulation.
 */
export function lightOnly(room: Room): Room {
  return {
    ...room,
    id: '',
    name: '',
    furniture: [],
    zones: [],
    spot: { x: 0, y: 0 },
    updatedAt: 0,
  };
}
