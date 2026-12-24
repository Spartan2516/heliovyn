import { afterEach, describe, expect, it, vi } from 'vitest';
import { DETAIL } from '../src/simulation/exposure';
import { Simulator, isAbort, type WorkerLike } from '../src/worker/client';
import type { FromWorker, ToWorker } from '../src/worker/protocol';
import { furniture, room } from './helpers';

/** Loads the real worker code with a stand-in for its global scope. */
async function connect() {
  vi.resetModules();
  const sent: FromWorker[] = [];
  const scope: {
    onmessage: ((event: { data: ToWorker }) => void) | null;
    postMessage: (m: FromWorker) => void;
  } = {
    onmessage: null,
    postMessage: (message) => {
      sent.push(message);
      const data = structuredClone(message);
      queueMicrotask(() => worker.onmessage?.({ data } as MessageEvent<FromWorker>));
    },
  };
  vi.stubGlobal('self', scope);
  await import('../src/worker/worker');
  const worker: WorkerLike = {
    onmessage: null,
    onerror: null,
    terminate: vi.fn(),
    postMessage: (message: ToWorker) => {
      const data = structuredClone(message);
      setTimeout(() => scope.onmessage?.({ data }), 0);
    },
  };
  return { simulator: new Simulator(() => worker), worker, sent };
}

const input = { room: room(), date: '2026-12-21', height: 0.75, settings: DETAIL.quick };
const slow = {
  ...input,
  room: room({ width: 20, depth: 20 }),
  settings: { cell: 0.03, step: 1 },
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('worker', () => {
  it('runs every kind of task', async () => {
    const { simulator } = await connect();
    const day = await simulator.run('day', input);
    expect(day.summary.most).toBeGreaterThan(0);
    const item = furniture();
    const plan = await simulator.run('place', {
      room: room({ furniture: [item] }),
      item,
      goal: { aim: 'seek', hours: [{ from: 600, to: 900 }], height: 0.75 },
      rules: { againstWall: false, keepWindowsClear: false, mayTurn: true, gap: 0 },
      dates: ['2026-12-21'],
      settings: DETAIL.quick,
    });
    expect(plan.best).toHaveLength(3);
    const year = await simulator.run('year', {
      room: room(),
      year: 2026,
      height: 0,
      at: { x: 2, y: 1 },
    });
    expect(year.days).toBe(365);
  });

  it('reports progress and stops when cancelled', async () => {
    const { simulator, sent } = await connect();
    const abort = new AbortController();
    const onProgress = vi.fn(() => {
      abort.abort();
    });
    const error: unknown = await simulator
      .run('day', slow, { signal: abort.signal, onProgress })
      .catch((e: unknown) => e);
    expect(isAbort(error)).toBe(true);
    expect(onProgress).toHaveBeenCalledOnce();
    // The next job runs, and the cancelled one never finishes.
    await simulator.run('day', input);
    expect(sent.filter((m) => m.type === 'done')).toHaveLength(1);
  });

  it('drops a job that is cancelled while waiting', async () => {
    const { simulator, sent } = await connect();
    const abort = new AbortController();
    const first = simulator.run('day', input);
    const second = simulator.run('day', slow, { signal: abort.signal });
    abort.abort();
    await expect(second).rejects.toSatisfy(isAbort);
    await first;
    expect(sent.filter((m) => m.type === 'done')).toHaveLength(1);
    await expect(simulator.run('day', input, { signal: abort.signal })).rejects.toSatisfy(isAbort);
  });

  it('passes on errors', async () => {
    const { simulator } = await connect();
    const place = { ...room().place, timeZone: 'Nowhere/Land' };
    await expect(simulator.run('day', { ...input, room: room({ place }) })).rejects.toThrow(
      /time zone/i,
    );
  });

  it('recovers when the worker itself fails', async () => {
    const { simulator, worker } = await connect();
    const job = simulator.run('day', input);
    worker.onerror?.({} as ErrorEvent);
    await expect(job).rejects.toThrow(/stopped unexpectedly/);
    expect(worker.terminate).toHaveBeenCalled();
    expect((await simulator.run('day', input)).date).toBe('2026-12-21');
  });
});
