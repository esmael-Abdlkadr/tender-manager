import type { Operator, SourceId, Sources, Value } from './sources.js';

const londonDay = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/London' });

export type Comparison = {
  kind: 'comparison';
  left: SourceId;
  operator: Operator;
  right: SourceId | Value;
  times: number;
  isExcused: boolean;
};

export type Deadline = { kind: 'deadline'; deadline: SourceId };

export type Check = Comparison | Deadline;

export type CheckResult = 'passed' | 'excused' | 'failed' | 'cannotCompare';

export function compare(
  left: SourceId,
  operator: Operator,
  right: SourceId | Value,
  times = 1,
): Comparison {
  return { kind: 'comparison', left, operator, right, times, isExcused: false };
}

export function sentBefore(deadline: SourceId): Deadline {
  return { kind: 'deadline', deadline };
}

export function sourcesOfCheck(check: Check): SourceId[] {
  switch (check.kind) {
    case 'comparison':
      return typeof check.right === 'string' ? [check.left, check.right] : [check.left];
    case 'deadline':
      return [check.deadline];
  }
}

export function runCheck(check: Check, sources: Sources, now: Date): CheckResult {
  switch (check.kind) {
    case 'comparison': {
      const result = runComparison(check, sources);
      return result === 'failed' && check.isExcused ? 'excused' : result;
    }
    case 'deadline': {
      const deadline = sources.get(check.deadline)?.value;
      return deadline?.kind === 'instant'
        ? toResult(now.getTime() <= Date.parse(deadline.time))
        : 'cannotCompare';
    }
  }
}

function runComparison(
  { left, operator, right, times }: Comparison,
  sources: Sources,
): CheckResult {
  const leftValue = sources.get(left)?.value;
  const rightValue = typeof right === 'string' ? sources.get(right)?.value : right;
  if (!leftValue || leftValue.kind !== rightValue?.kind) {
    return 'cannotCompare';
  }

  const ours = amountOf(leftValue);
  const limit = amountOf(rightValue) * times;
  if (Number.isNaN(ours) || Number.isNaN(limit)) {
    return 'cannotCompare';
  }
  switch (operator) {
    case 'above':
      return toResult(ours > limit);
    case 'atLeast':
      return toResult(ours >= limit);
    case 'atMost':
      return toResult(ours <= limit);
  }
}

export function amountOf(value: Value): number {
  switch (value.kind) {
    case 'money':
      return value.pence;
    case 'instant':
      return Date.parse(dayInLondon(value.time));
    case 'number':
      return value.amount;
    case 'text':
      return Number.NaN;
  }
}

function toResult(hasPassed: boolean): CheckResult {
  return hasPassed ? 'passed' : 'failed';
}

export function dayInLondon(time: string): string {
  const parsed = new Date(time);
  return Number.isNaN(parsed.getTime()) ? time : londonDay.format(parsed);
}
