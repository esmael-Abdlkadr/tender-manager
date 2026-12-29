import type { Comparison } from './check.js';
import { instant, type Operator, type SourceId, type Sources, type Value } from './sources.js';

const mirrored: Record<Operator, 'up' | 'down'> = { above: 'down', atLeast: 'down', atMost: 'up' };
const direct: Record<Operator, 'up' | 'down'> = { above: 'up', atLeast: 'up', atMost: 'down' };
const penceInPound = 100;

export function solveCheck(check: Comparison, sourceId: SourceId, sources: Sources): Value | null {
  const { left, operator, right, times } = check;
  const leftValue = sources.get(left)?.value;
  const rightValue = typeof right === 'string' ? sources.get(right)?.value : right;
  if (!leftValue || leftValue.kind !== rightValue?.kind) {
    return null;
  }
  const isStrict = operator === 'above';
  return sourceId === left
    ? scale(rightValue, times, direct[operator], isStrict ? 1 : 0)
    : scale(leftValue, 1 / times, mirrored[operator], isStrict ? -1 : 0);
}

function scale(
  value: Value,
  factor: number,
  direction: 'up' | 'down',
  extra: number,
): Value | null {
  const round = (amount: number) =>
    (direction === 'up' ? Math.ceil(withoutNoise(amount)) : Math.floor(withoutNoise(amount))) +
    extra;
  switch (value.kind) {
    case 'money':
      return {
        kind: 'money',
        pence: round((value.pence * factor) / penceInPound) * penceInPound,
      };
    case 'number':
      return { kind: 'number', amount: round(value.amount * factor) };
    case 'instant':
      return instant(value.time);
    case 'text':
      return null;
  }
}

function withoutNoise(amount: number): number {
  return Number(amount.toFixed(6));
}
