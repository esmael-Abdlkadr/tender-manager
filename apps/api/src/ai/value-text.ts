import { valueSchema } from '@tender/contract';
import { instant, money, number, numbersIn, text, type Value } from '@tender/engine';
import { z } from 'zod';

const instantSchema = z.iso.datetime({ offset: true });

export function writeValue(value: Value): string {
  switch (value.kind) {
    case 'money':
      return `${(value.pence / 100).toLocaleString('en-GB')} GBP`;
    case 'instant':
      return value.time;
    case 'number':
      return value.amount.toString();
    case 'text':
      return value.text;
  }
}

export function readValue(kind: Value['kind'], written: string): Value | null {
  switch (kind) {
    case 'money':
      return withOneNumber(written, money);
    case 'number':
      return withOneNumber(written, number);
    case 'instant':
      return instantSchema.safeParse(written).success ? instant(written) : null;
    case 'text':
      return valueSchema.safeParse(text(written)).data ?? null;
  }
}

function withOneNumber(written: string, toValue: (amount: number) => Value): Value | null {
  const [amount, ...others] = numbersIn(written);
  return amount !== undefined && others.length === 0 ? toValue(amount) : null;
}
