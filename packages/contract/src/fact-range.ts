import type { Value } from '@tender/engine';

export type FactRange = { minimum: number; maximum?: number; isWhole?: boolean };

const factRanges: Readonly<Partial<Record<string, FactRange>>> = {
  'team-size': { minimum: 1, isWhole: true },
  price: { minimum: 0 },
  'lowest-price': { minimum: 0 },
  'yearly-sales': { minimum: 0 },
  'cyber-insurance': { minimum: 0 },
  'credit-score': { minimum: 0, maximum: 100, isWhole: true },
  'current-ratio': { minimum: 0 },
  'weeks-between-starts': { minimum: 0, isWhole: true },
};

export function readFactRange(factId: string): FactRange | undefined {
  return factRanges[factId];
}

export function isPossibleFact(factId: string, value: Value): boolean {
  const range = readFactRange(factId);
  const amount = readAmount(value);
  if (!range || amount === null) {
    return true;
  }
  const { isWhole = false, maximum = Infinity, minimum } = range;
  return amount >= minimum && amount <= maximum && (!isWhole || Number.isInteger(amount));
}

function readAmount(value: Value): number | null {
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
