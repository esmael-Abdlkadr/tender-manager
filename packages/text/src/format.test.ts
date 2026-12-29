import { describe, expect, it } from 'vitest';
import { formatAgo, formatDate, formatFileSize } from './format.js';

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
