import { describe, expect, it } from 'vitest';
import { formatDate, formatFileSize } from './format';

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
