import { setTimeout as wait } from 'node:timers/promises';

export function inTime<T>(work: Promise<T>, limitMs: number): Promise<T | null> {
  return Promise.race([work, wait(limitMs, null, { ref: false })]);
}
