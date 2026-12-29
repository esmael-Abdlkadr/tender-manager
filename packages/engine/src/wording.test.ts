import { describe, expect, it } from 'vitest';
import { compare } from './check.js';
import { number, type Sources } from './sources.js';
import { isUpToDate, reword, withCurrentVersions, type Wording } from './wording.js';

const now = new Date('2026-12-15T16:00:00Z');

function scores(creditScore: number, version = 1): Sources {
  return new Map([
    ['credit-score', { id: 'credit-score', version, value: number(creditScore) }],
    ['current-ratio', { id: 'current-ratio', version: 1, value: number(1.6) }],
  ]);
}

const excused: Wording = {
  sentence: 'An expert can look at our accounts.',
  checks: [
    { ...compare('credit-score', 'above', number(50)), isExcused: true },
    { ...compare('current-ratio', 'atLeast', number(1)), isExcused: true },
  ],
  sourceVersions: {},
};

function excusesOf({ checks }: Wording): boolean[] {
  return checks.map((check) => check.kind === 'comparison' && check.isExcused);
}

describe('reword', () => {
  it('keeps an excuse only for a check that fails now', () => {
    expect(excusesOf(reword(excused, excused.sentence, scores(40), now))).toEqual([true, false]);
    expect(excusesOf(reword(excused, excused.sentence, scores(62), now))).toEqual([false, false]);
  });

  it('drops the excuse when a person changes the words', () => {
    const wording = reword(excused, 'We meet all limits.', scores(40), now);

    expect(wording.sentence).toBe('We meet all limits.');
    expect(excusesOf(wording)).toEqual([false, false]);
  });
});

describe('withCurrentVersions', () => {
  it('returns only the wording, even if it comes from a saved row', () => {
    const row = { ...excused, approvedAt: now };

    expect(withCurrentVersions(row, scores(40, 3))).toEqual({
      sentence: excused.sentence,
      checks: excused.checks,
      sourceVersions: { 'credit-score': 3, 'current-ratio': 1 },
    });
  });
});

describe('isUpToDate', () => {
  it('is true only for the versions of now', () => {
    const wording = reword(excused, excused.sentence, scores(40), now);

    expect(isUpToDate(wording, scores(40))).toBe(true);
    expect(isUpToDate(wording, scores(40, 2))).toBe(false);
    expect(isUpToDate(wording, new Map())).toBe(false);
  });
});
