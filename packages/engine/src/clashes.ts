import { dayInLondon } from './check.js';

export type ProjectStart = { bidId: string; startsAt: string };

export type Clash = { first: ProjectStart; second: ProjectStart; weeks: number };

const weekMs = 7 * 24 * 3_600_000;

export function findClashes(starts: readonly ProjectStart[], weeksBetween: number): Clash[] {
  const inOrder = starts.toSorted((left, right) => toDay(left) - toDay(right));
  return inOrder.flatMap((second, index) => {
    const first = inOrder[index - 1];
    const weeks = first ? Math.floor((toDay(second) - toDay(first)) / weekMs) : weeksBetween;
    return first && weeks < weeksBetween ? [{ first, second, weeks }] : [];
  });
}

function toDay({ startsAt }: ProjectStart): number {
  return Date.parse(dayInLondon(startsAt));
}
