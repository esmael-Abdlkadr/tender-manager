import type { Check } from './check.js';
import type { Limit, Source, Value } from './sources.js';

export function hasUncheckedLimit({ quotes = [] }: Source, checks: readonly Check[]): boolean {
  const limits = quotes.flatMap(({ limit }) => limit ?? []);
  return limits.some((limit) => {
    const sameLimits = limits.filter((other) => isSameLimit(other, limit));
    return checks.filter((check) => checksLimit(check, limit)).length < sameLimits.length;
  });
}

function isSameLimit(first: Limit, second: Limit): boolean {
  return first.operator === second.operator && first.amount === second.amount;
}

function checksLimit(check: Check, { amount, operator }: Limit): boolean {
  return (
    check.kind === 'comparison' &&
    check.operator === operator &&
    check.times === 1 &&
    typeof check.right !== 'string' &&
    toAmount(check.right) === amount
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
