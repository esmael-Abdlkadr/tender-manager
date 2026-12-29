import { money, number, text } from '@tender/engine';
import { describe, expect, it } from 'vitest';
import type { TitledSources } from './format-value.js';
import { restorePlaces, toPlainText } from './plain-text.js';

const sources: TitledSources = new Map(
  [
    { id: 'price', title: 'Our price', value: money(230_000) },
    { id: 'credit-score', title: 'Credit score', value: number(62) },
    { id: 'function-list', title: 'Function list', value: text('Version 3') },
  ].map((fact) => [fact.id, { ...fact, version: 1, isPrivate: false }]),
);

const original = 'Score {credit-score}, price {price}, list {function-list}.';

describe('a sentence that a person edits', () => {
  it('shows values, not places', () => {
    expect(toPlainText(original, sources)).toBe('Score 62, price 230,000 GBP, list Version 3.');
  });

  it('gets its places back when the values are still there', () => {
    expect(restorePlaces(toPlainText(original, sources), original, sources)).toBe(original);
  });

  it.each([
    ['We ask 230,000 GBP in total.', 'We ask {price} in total.'],
    ['We ask £230,000 in total.', 'We ask {price} in total.'],
    ['We ask £230,000.50 in total.', 'We ask £230,000.50 in total.'],
    ['Our score is 65.', 'Our score is 65.'],
    ['Our score is 62.5.', 'Our score is 62.5.'],
    ['Our score is 162.', 'Our score is 162.'],
    ['We have 62 and 62.', 'We have {credit-score} and 62.'],
  ])('turns "%s" into "%s"', (edited, expected) => {
    expect(restorePlaces(edited, original, sources)).toBe(expected);
  });
});
