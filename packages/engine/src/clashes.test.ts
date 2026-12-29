import { describe, expect, it } from 'vitest';
import { findClashes } from './clashes.js';

const finance = { bidId: 'finance', startsAt: '2027-04-01T00:00:00+01:00' };
const maps = { bidId: 'maps', startsAt: '2027-04-21T00:00:00+01:00' };
const websites = { bidId: 'websites', startsAt: '2027-12-01T00:00:00Z' };

describe('findClashes', () => {
  it('finds two projects that start too close to each other', () => {
    expect(findClashes([websites, maps, finance], 8)).toEqual([
      { first: finance, second: maps, weeks: 2 },
    ]);
  });

  it('finds nothing when the team can start both', () => {
    expect(findClashes([maps, finance], 2)).toEqual([]);
    expect(findClashes([finance], 8)).toEqual([]);
  });

  it('counts days in London', () => {
    const midnight = { bidId: 'other', startsAt: '2027-04-14T23:00:00Z' };
    expect(findClashes([finance, midnight], 2)).toEqual([]);
  });
});
