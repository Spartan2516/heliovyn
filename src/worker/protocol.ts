import { optimize, type Plan, type Request } from '../placement/optimize';
import type { Room } from '../rooms/model';
import { exposeDay, type DayExposure, type Job, type Settings } from '../simulation/exposure';
import { spotYear, type SpotYear } from '../simulation/spot';
import type { IsoDate } from '../solar/time';

/** Everything the worker can calculate. Inputs and outputs are plain data. */
export interface Tasks {
  day: {
    input: { room: Room; date: IsoDate; height: number; settings: Settings };
    output: DayExposure;
  };
  place: { input: Request; output: Plan };
  year: {
    input: { room: Room; year: number; height: number; at: { x: number; y: number } };
    output: SpotYear;
  };
}

export type TaskName = keyof Tasks;

export type ToWorker =
  | { [K in TaskName]: { type: 'start'; id: number; task: K; input: Tasks[K]['input'] } }[TaskName]
  | { type: 'cancel'; id: number };

export type FromWorker =
  | { type: 'progress'; id: number; value: number }
  | { type: 'done'; id: number; output: Tasks[TaskName]['output'] }
  | { type: 'failed'; id: number; message: string };

export function startTask(
  message: Extract<ToWorker, { type: 'start' }>,
): Job<Tasks[TaskName]['output']> {
  switch (message.task) {
    case 'day': {
      const { room, date, height, settings } = message.input;
      return exposeDay(room, date, height, settings);
    }
    case 'place':
      return optimize(message.input);
    case 'year': {
      const { room, year, height, at } = message.input;
      return spotYear(room, year, height, at);
    }
  }
}
