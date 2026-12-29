import { bidSchema } from '@tender/contract';
import { describe, expect, it } from 'vitest';
import { readBuyerChange } from './buyer-change';
import firstBidFile from './first-bid.json';

const bid = bidSchema.parse(firstBidFile);
const idsOf = (items: { id: string }[]) => items.map(({ id }) => id);

describe('the change of 15 December', () => {
  it('puts each rule next to the promise that it hits', () => {
    const change = readBuyerChange(bid);

    expect(idsOf(change.rules)).toEqual([
      'quality-and-price',
      'software-functions',
      'finance-check',
    ]);
    expect(idsOf(change.hitPromises)).toEqual(['price', 'functions', 'finance']);
  });

  it('keeps every other promise apart', () => {
    const { hitPromises, otherPromises } = readBuyerChange(bid);

    expect(otherPromises).toHaveLength(bid.promises.length - hitPromises.length);
    expect(otherPromises.every(({ status }) => status.kind === 'safe')).toBe(true);
  });
});
