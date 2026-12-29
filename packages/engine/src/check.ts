import type { SourceId, Sources, Value } from './sources.js';

type Comparison = {
  kind: 'comparison';
  left: SourceId;
  operator: 'above' | 'atLeast' | 'atMost';
  right: SourceId | Value;
  times?: number;
};

type Deadline = { kind: 'deadline'; deadline: SourceId };

export type Check = Comparison | Deadline;

export type CheckResult =
  { kind: 'passed' } | { kind: 'failed' } | { kind: 'missing'; sourceId: SourceId };

export function runCheck(check: Check, sources: Sources, now: Date): CheckResult {
  switch (check.kind) {
    case 'comparison':
      return compare(check, sources);
    case 'deadline': {
      const deadline = sources.get(check.deadline)?.value;
      return deadline?.kind === 'instant'
        ? toResult(now.getTime() <= Date.parse(deadline.time))
        : { kind: 'missing', sourceId: check.deadline };
    }
  }
}

function compare({ left, operator, right, times = 1 }: Comparison, sources: Sources): CheckResult {
  const leftValue = sources.get(left)?.value;
  const rightValue = typeof right === 'string' ? sources.get(right)?.value : right;
  if (!leftValue) {
    return { kind: 'missing', sourceId: left };
  }
  if (rightValue?.kind !== leftValue.kind) {
    return { kind: 'missing', sourceId: typeof right === 'string' ? right : left };
  }

  const ours = toNumber(leftValue);
  const limit = toNumber(rightValue) * times;
  switch (operator) {
    case 'above':
      return toResult(ours > limit);
    case 'atLeast':
      return toResult(ours >= limit);
    case 'atMost':
      return toResult(ours <= limit);
  }
}

function toNumber(value: Value): number {
  switch (value.kind) {
    case 'money':
      return value.pence;
    case 'instant':
      return Date.parse(value.time);
    case 'number':
      return value.amount;
  }
}

function toResult(hasPassed: boolean): CheckResult {
  return { kind: hasPassed ? 'passed' : 'failed' };
}
