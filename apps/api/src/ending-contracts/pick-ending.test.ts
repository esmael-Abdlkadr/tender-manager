import { describe, expect, it } from 'vitest';
import { endingContract } from '../testing/fake-contracts-finder.js';
import { isSameWork, pickEnding } from './pick-ending.js';

const now = new Date('2026-12-30T00:00:00Z');

function pick(...contracts: ReturnType<typeof endingContract>[]): string[] {
  return pickEnding('website', contracts, now).map(({ buyer }) => buyer);
}

describe('the contracts that end soon', () => {
  it('have all the words in the title and end in 2 to 12 months', () => {
    const contracts = [
      endingContract('Website hosting', 'In time', '2027-06-30'),
      endingContract('Finance system', 'Another kind of work', '2027-06-30'),
      endingContract('Website', 'Too soon', '2027-02-27'),
      endingContract('Website', 'Too late', '2027-12-31'),
      endingContract('Website', 'Over', '2026-06-30'),
      endingContract('Website', 'No last day', null),
    ];
    expect(pick(...contracts)).toEqual(['In time']);
  });

  it('are worth the work and have a holder', () => {
    const contract = endingContract('Website', 'A council', '2027-06-30');
    expect(pick({ ...contract, awardedValue: 9_999 })).toEqual([]);
    expect(pick({ ...contract, awardedSupplier: '' })).toEqual([]);
    expect(pick({ ...contract, awardedValue: 10_000 })).toEqual(['A council']);
  });

  it('leave out a buyer that already has a newer contract', () => {
    const old = endingContract('Website', 'Leeds Council', '2027-06-30');
    const newer = endingContract('New website', 'LEEDS COUNCIL', '2030-06-30');
    expect(pick(old, newer)).toEqual([]);
    expect(pick(old, endingContract('Website', 'Leeds Council', '2027-08-31'))).toHaveLength(1);
  });

  it('know the new tender of the same buyer', () => {
    const contract = { buyer: 'Leeds Council', words: 'website' };
    expect(isSameWork(contract, { buyer: 'LEEDS COUNCIL', title: 'A new website' })).toBe(true);
    expect(isSameWork(contract, { buyer: 'Leeds Council', title: 'Road signs' })).toBe(false);
    expect(isSameWork(contract, { buyer: 'York Council', title: 'A new website' })).toBe(false);
  });
});
