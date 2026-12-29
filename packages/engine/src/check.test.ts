import { describe, expect, it } from 'vitest';
import { compare, runCheck, sentBefore } from './check.js';
import { instant, money, number, type Sources, text } from './sources.js';

const now = new Date('2026-12-15T16:00:00Z');

const sources: Sources = new Map([
  ['credit-score', { id: 'credit-score', version: 1, value: number(62) }],
  ['profit', { id: 'profit', version: 1, value: money(0) }],
  ['certificate', { id: 'certificate', version: 1, value: text('ISO 27001') }],
  ['last-day', { id: 'last-day', version: 1, value: instant('2027-01-22T12:00:00Z') }],
]);

describe('runCheck', () => {
  it.each([
    ['above', 61, 'passed'],
    ['above', 62, 'failed'],
    ['atLeast', 62, 'passed'],
    ['atLeast', 63, 'failed'],
    ['atMost', 62, 'passed'],
    ['atMost', 61, 'failed'],
  ] as const)('a score of 62 %s %i has %s', (operator, amount, result) => {
    expect(runCheck(compare('credit-score', operator, number(amount)), sources, now)).toBe(result);
  });

  it('is excused when the buyer accepts another way, but only if it fails', () => {
    const excused = (amount: number) => ({
      ...compare('credit-score', 'atLeast', number(amount)),
      isExcused: true,
    });

    expect(runCheck(excused(63), sources, now)).toBe('excused');
    expect(runCheck(excused(62), sources, now)).toBe('passed');
    expect(runCheck({ ...excused(62), left: 'net-assets' }, sources, now)).toBe('cannotCompare');
  });

  it.each([
    ['2027-04-01T00:00:00Z', 'passed'],
    ['2027-04-02T00:00:00Z', 'failed'],
  ])('a team that is free at %s has %s for a start on 1 April in London', (time, result) => {
    const dates: Sources = new Map([
      ['free-from', { id: 'free-from', version: 1, value: instant(time) }],
      ['start', { id: 'start', version: 1, value: instant('2027-04-01T00:00:00+01:00') }],
    ]);

    expect(runCheck(compare('free-from', 'atMost', 'start'), dates, now)).toBe(result);
  });

  it.each([
    ['money with a number', compare('profit', 'atLeast', 'credit-score')],
    ['one text with another', compare('certificate', 'atLeast', text('ISO 9001'))],
    ['something that is not there', compare('profit', 'atLeast', 'net-assets')],
    ['the time now with a number', sentBefore('credit-score')],
  ])('never compares %s', (_, check) => {
    expect(runCheck(check, sources, now)).toBe('cannotCompare');
  });

  it.each([
    ['2027-01-22T12:00:00Z', 'passed'],
    ['2027-01-22T12:00:01Z', 'failed'],
  ])('at %s the last day to send has %s', (time, result) => {
    expect(runCheck(sentBefore('last-day'), sources, new Date(time))).toBe(result);
  });
});
