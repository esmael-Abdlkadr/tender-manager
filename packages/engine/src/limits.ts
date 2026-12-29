import type { Check } from './check.js';
import type { Limit, Source, SourceId, Value } from './sources.js';

export function hasUncheckedLimit(
  { id, quotes = [], value }: Source,
  checks: readonly Check[],
): boolean {
  const ownAmount = toAmount(value);
  const amounts = new Map(ownAmount === null ? [] : [[id, ownAmount]]);
  const limits = quotes.flatMap(({ limit }) => limit ?? []);
  return limits.some((limit) => {
    const sameLimits = limits.filter((other) => isSameLimit(other, limit));
    return checks.filter((check) => checksLimit(check, limit, amounts)).length < sameLimits.length;
  });
}

function isSameLimit(first: Limit, second: Limit): boolean {
  return first.operator === second.operator && first.amount === second.amount;
}

function checksLimit(
  check: Check,
  { amount, operator }: Limit,
  amounts: ReadonlyMap<SourceId, number>,
): boolean {
  return (
    check.kind === 'comparison' &&
    check.operator === operator &&
    check.times === 1 &&
    (typeof check.right === 'string' ? amounts.get(check.right) : toAmount(check.right)) === amount
  );
}

function toAmount(value: Value): number | null {
  switch (value.kind) {
    case 'money':
      return value.pence / 100;
    case 'number':
      return value.amount;
    case 'instant':
    case 'text':
      return null;
  }
}
