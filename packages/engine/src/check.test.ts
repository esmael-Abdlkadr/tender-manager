import { describe, expect, it } from 'vitest';
import { type Check, runCheck } from './check.js';
import { instant, money, number, type Sources } from './sources.js';

const now = new Date('2026-12-15T16:00:00Z');

const sources: Sources = new Map([
  ['credit-score', { id: 'credit-score', version: 1, value: number(62) }],
  ['profit', { id: 'profit', version: 1, value: money(0) }],
  ['last-day', { id: 'last-day', version: 1, value: instant('2027-01-22T12:00:00Z') }],
]);

function check(operator: 'above' | 'atLeast' | 'atMost', amount: number): Check {
  return { kind: 'comparison', left: 'credit-score', operator, right: number(amount) };
}

describe('runCheck', () => {
  it.each([
    ['above', 61, 'passed'],
    ['above', 62, 'failed'],
    ['atLeast', 62, 'passed'],
    ['atLeast', 63, 'failed'],
    ['atMost', 62, 'passed'],
    ['atMost', 61, 'failed'],
  ] as const)('a score of 62 %s %i has %s', (operator, amount, kind) => {
    expect(runCheck(check(operator, amount), sources, now).kind).toBe(kind);
  });

  it('never compares money with a number', () => {
    const wrongKinds: Check = {
      kind: 'comparison',
      left: 'profit',
      operator: 'atLeast',
      right: 'credit-score',
    };

    expect(runCheck(wrongKinds, sources, now)).toEqual({
      kind: 'missing',
      sourceId: 'credit-score',
    });
  });

  it.each([
    ['2027-01-22T12:00:00Z', 'passed'],
    ['2027-01-22T12:00:01Z', 'failed'],
  ])('at %s the last day to send has %s', (time, kind) => {
    const deadline: Check = { kind: 'deadline', deadline: 'last-day' };

    expect(runCheck(deadline, sources, new Date(time)).kind).toBe(kind);
  });
});
