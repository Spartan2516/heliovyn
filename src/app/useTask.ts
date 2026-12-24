import { useEffect, useRef, useState } from 'react';
import { isAbort, simulator } from '../worker/client';
import type { TaskName, Tasks } from '../worker/protocol';

export interface TaskState<T> {
  /** The latest finished result. It stays while a newer one is being calculated. */
  output: T | null;
  /** The input that `output` belongs to. */
  key: string | null;
  running: boolean;
  progress: number;
  error: string | null;
  cancelled: boolean;
  cancel: () => void;
  retry: () => void;
}

/**
 * Runs one or more calculations of the same kind in the worker whenever their input changes, and
 * cancels the ones that are out of date. Pass null to run nothing.
 */
export function useTasks<K extends TaskName>(
  task: K,
  inputs: Tasks[K]['input'][] | null,
  delay = 60,
): TaskState<Tasks[K]['output'][]> {
  const key = inputs ? JSON.stringify(inputs) : null;
  const latest = useRef(inputs);
  useEffect(() => {
    latest.current = inputs;
  });
  const [result, setResult] = useState<{ output: Tasks[K]['output'][]; key: string } | null>(null);
  const [ended, setEnded] = useState<{ key: string; error: string | null } | null>(null);
  const [progress, setProgress] = useState(0);
  const [attempt, setAttempt] = useState(0);
  const controller = useRef<AbortController | null>(null);

  useEffect(() => {
    if (key === null) return;
    const abort = new AbortController();
    controller.current = abort;
    const timer = setTimeout(() => {
      setProgress(0);
      setEnded(null);
      const jobs = latest.current ?? [];
      const parts = jobs.map(() => 0);
      Promise.all(
        jobs.map((input, i) =>
          simulator
            .run(task, input, {
              signal: abort.signal,
              onProgress: (value) => {
                parts[i] = value;
                setProgress(parts.reduce((a, b) => a + b, 0) / parts.length);
              },
            })
            .then((output) => {
              parts[i] = 1;
              return output;
            }),
        ),
      ).then(
        (output) => {
          if (!abort.signal.aborted) setResult({ output, key });
        },
        (error: unknown) => {
          if (isAbort(error)) return;
          setEnded({ key, error: error instanceof Error ? error.message : String(error) });
          abort.abort();
        },
      );
    }, delay);
    return () => {
      clearTimeout(timer);
      abort.abort();
    };
  }, [task, key, delay, attempt]);

  const stopped = ended !== null && ended.key === key;
  return {
    output: result?.output ?? null,
    key: result?.key ?? null,
    running: key !== null && result?.key !== key && !stopped,
    progress,
    error: stopped ? ended.error : null,
    cancelled: stopped && ended.error === null,
    cancel: () => {
      controller.current?.abort();
      if (key !== null) setEnded({ key, error: null });
    },
    retry: () => {
      setEnded(null);
      setAttempt((n) => n + 1);
    },
  };
}

export function useTask<K extends TaskName>(
  task: K,
  input: Tasks[K]['input'] | null,
  delay?: number,
): TaskState<Tasks[K]['output']> {
  const state = useTasks(task, input ? [input] : null, delay);
  return { ...state, output: state.output?.[0] ?? null };
}
