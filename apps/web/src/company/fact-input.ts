import type { Value } from '@tender/engine';
import type { ComponentProps } from 'react';

export const inputRules = {
  money: { type: 'number', step: '0.01' },
  number: { type: 'number', step: 'any' },
  instant: { type: 'date', max: '9999-12-31' },
  text: { type: 'text', maxLength: 500 },
} satisfies Record<Value['kind'], ComponentProps<'input'>>;

export function toInputText(value: Value): string {
  switch (value.kind) {
    case 'money':
      return (value.pence / 100).toString();
    case 'number':
      return value.amount.toString();
    case 'instant':
      return value.time.slice(0, 10);
    case 'text':
      return value.text;
  }
}

export function readInputText(text: string, kind: Value['kind']): Value | null {
  const trimmed = text.trim();
  if (trimmed === '') {
    return null;
  }
  switch (kind) {
    case 'money': {
      const pence = Math.round(Number(trimmed) * 100);
      return Number.isSafeInteger(pence) ? { kind, pence } : null;
    }
    case 'number': {
      const amount = Number(trimmed);
      return Number.isFinite(amount) ? { kind, amount } : null;
    }
    case 'instant':
      return Number.isNaN(Date.parse(trimmed)) ? null : { kind, time: `${trimmed}T00:00:00Z` };
    case 'text':
      return { kind, text: trimmed };
  }
}
