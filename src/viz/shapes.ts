import type { Room, RoomWindow } from '../rooms/model';

/** Where a window cuts through the wall on the plan, in metres. */
export function windowBox(room: Pick<Room, 'width' | 'depth'>, w: RoomWindow, wall: number) {
  if (w.wall === 'top') return { x: w.offset, y: -wall, width: w.width, height: wall };
  if (w.wall === 'bottom') return { x: w.offset, y: room.depth, width: w.width, height: wall };
  if (w.wall === 'left') return { x: -wall, y: w.offset, width: wall, height: w.width };
  return { x: room.width, y: w.offset, width: wall, height: w.width };
}
