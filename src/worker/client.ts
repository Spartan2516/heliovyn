import type { FromWorker, TaskName, Tasks, ToWorker } from './protocol';

export interface RunOptions {
  signal?: AbortSignal;
  onProgress?: (value: number) => void;
}

interface Waiting {
  resolve: (output: never) => void;
  reject: (error: Error) => void;
  onProgress: ((value: number) => void) | undefined;
}

export type WorkerLike = Pick<Worker, 'postMessage' | 'terminate'> & {
  onmessage: ((event: MessageEvent<FromWorker>) => void) | null;
  onerror: ((event: ErrorEvent) => void) | null;
};

/** Runs calculations in one background worker, with progress and cancellation. */
export class Simulator {
  private worker: WorkerLike | null = null;
  private readonly waiting = new Map<number, Waiting>();
  private nextId = 1;

  constructor(private readonly create: () => WorkerLike) {}

  run<K extends TaskName>(
    task: K,
    input: Tasks[K]['input'],
    { signal, onProgress }: RunOptions = {},
  ): Promise<Tasks[K]['output']> {
    return new Promise((resolve, reject) => {
      if (signal?.aborted) {
        reject(new DOMException('Cancelled', 'AbortError'));
        return;
      }
      const worker = this.connect();
      const id = this.nextId++;
      this.waiting.set(id, { resolve, reject, onProgress });
      signal?.addEventListener(
        'abort',
        () => {
          if (!this.waiting.delete(id)) return;
          worker.postMessage({ type: 'cancel', id } satisfies ToWorker);
          reject(new DOMException('Cancelled', 'AbortError'));
        },
        { once: true },
      );
      worker.postMessage({ type: 'start', id, task, input } as ToWorker);
    });
  }

  private connect(): WorkerLike {
    if (this.worker) return this.worker;
    const worker = this.create();
    worker.onmessage = ({ data }) => {
      const entry = this.waiting.get(data.id);
      if (!entry) return;
      if (data.type === 'progress') {
        entry.onProgress?.(data.value);
        return;
      }
      this.waiting.delete(data.id);
      if (data.type === 'done') entry.resolve(data.output as never);
      else entry.reject(new Error(data.message));
    };
    // The worker itself failed. Give up on its jobs and start a fresh one next time.
    worker.onerror = () => {
      worker.terminate();
      this.worker = null;
      const failed = [...this.waiting.values()];
      this.waiting.clear();
      for (const entry of failed) entry.reject(new Error('The simulation stopped unexpectedly.'));
    };
    this.worker = worker;
    return worker;
  }
}

export const simulator = new Simulator(
  () => new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' }) as WorkerLike,
);

export const isAbort = (error: unknown) =>
  error instanceof DOMException && error.name === 'AbortError';
