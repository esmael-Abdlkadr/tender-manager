import { describe, expect, it } from 'vitest';
import { formatValue } from './format-value.js';
import { formatAgo, formatDate, formatFileSize, formatTimeLeft } from './format.js';

describe('formatFileSize', () => {
  it.each([
    [1, '1 byte'],
    [1536, '1.5 kB'],
    [5 * 1024 * 1024, '5 MB'],
  ])('writes %i as %s', (byteSize, text) => {
    expect(formatFileSize(byteSize)).toBe(text);
  });
});

describe('formatDate', () => {
  it('uses the date in London', () => {
    expect(formatDate('2027-06-30T23:30:00.000Z')).toBe('1 July 2027');
  });
});

describe('formatAgo', () => {
  it.each([
    ['2026-12-29T11:59:30.000Z', 'just now'],
    ['2026-12-29T11:59:00.000Z', '1 minute ago'],
    ['2026-12-29T11:15:59.000Z', '44 minutes ago'],
    ['2026-12-29T09:00:00.000Z', '3 hours ago'],
    ['2026-12-27T11:00:00.000Z', '2 days ago'],
  ])('writes %s as "%s"', (instant, text) => {
    expect(formatAgo(instant, new Date('2026-12-29T12:00:00.000Z'))).toBe(text);
  });
});

describe('formatTimeLeft', () => {
  it.each([
    ['2026-12-29T12:00:00.000Z', 'closed'],
    ['2026-12-29T13:59:00.000Z', '1 hour left'],
    ['2026-12-31T11:59:00.000Z', '47 hours left'],
    ['2026-12-31T12:00:00.000Z', '2 days left'],
  ])('writes %s as "%s"', (instant, text) => {
    expect(formatTimeLeft(instant, new Date('2026-12-29T12:00:00.000Z'))).toBe(text);
  });
});

describe('formatValue', () => {
  it.each([
    ['2027-01-22T12:00:00.000Z', '22 January 2027, 12:00'],
    ['2027-03-01T00:00:00.000Z', '1 March 2027'],
    ['2027-04-20T23:00:00.000Z', '21 April 2027'],
  ])('writes the time %s as "%s"', (time, text) => {
    expect(formatValue({ kind: 'instant', time })).toBe(text);
  });
});
