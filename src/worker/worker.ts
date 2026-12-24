import { startTask, type FromWorker, type ToWorker } from './protocol';

/** Longest stretch of uninterrupted work, so that a cancel message is seen promptly. */
const SLICE_MS = 24;

const cancelled = new Set<number>();
const queue: Extract<ToWorker, { type: 'start' }>[] = [];
let running = false;

const send = (message: FromWorker) => {
  self.postMessage(message);
};

/** Lets waiting messages in. A message channel avoids the minimum delay of nested timers. */
const breathe = () =>
  new Promise<void>((resolve) => {
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = () => {
      port1.close();
      resolve();
    };
    port2.postMessage(null);
  });

async function run(message: Extract<ToWorker, { type: 'start' }>): Promise<void> {
  const { id } = message;
  try {
    const job = startTask(message);
    let resumed = performance.now();
    for (;;) {
      if (cancelled.has(id)) return;
      const next = job.next();
      if (next.done) {
        send({ type: 'done', id, output: next.value });
        return;
      }
      if (performance.now() - resumed > SLICE_MS) {
        send({ type: 'progress', id, value: next.value });
        await breathe();
        resumed = performance.now();
      }
    }
  } catch (error) {
    send({ type: 'failed', id, message: error instanceof Error ? error.message : String(error) });
  } finally {
    cancelled.delete(id);
  }
}

async function drain(): Promise<void> {
  if (running) return;
  running = true;
  for (let next = queue.shift(); next; next = queue.shift()) await run(next);
  running = false;
}

self.onmessage = ({ data }: MessageEvent<ToWorker>) => {
  if (data.type === 'start') {
    queue.push(data);
    void drain();
    return;
  }
  const waiting = queue.findIndex((message) => message.id === data.id);
  if (waiting >= 0) queue.splice(waiting, 1);
  else cancelled.add(data.id);
};
