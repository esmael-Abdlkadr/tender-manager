import { setTimeout as wait } from 'node:timers/promises';
import { expect, it } from 'vitest';
import { inTime } from './in-time.js';

it('waits only for a limited time, and the work goes on', async () => {
  const saved: string[] = [];
  const work = wait(80).then(() => saved.push('done'));

  expect(await inTime(work, 5)).toBeNull();
  expect(saved).toEqual([]);
  await work;
  expect(saved).toEqual(['done']);
  expect(await inTime(work, 5)).toBe(1);
});
