import { instant, money, number, text, type Value } from '@tender/engine';
import { describe, expect, it } from 'vitest';
import { readInputText, toInputText } from './fact-input';

describe('a fact in an input', () => {
  it.each<Value>([
    money(230_000),
    money(0.29),
    number(1.6),
    text('Version 3'),
    instant('2027-03-01T00:00:00Z'),
  ])('comes back as the same value: %j', (value) => {
    expect(readInputText(toInputText(value), value.kind)).toEqual(value);
  });

  it.each([
    ['', 'text'],
    ['  ', 'number'],
    ['many', 'money'],
    ['tomorrow', 'instant'],
  ] as const)('refuses "%s" as %s', (typed, kind) => {
    expect(readInputText(typed, kind)).toBeNull();
  });
});
