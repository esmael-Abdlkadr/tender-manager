import { type Bid, bidSchema } from '@tender/contract';
import { money } from '@tender/engine';
import { formatReason } from '@tender/text';
import { describe, expect, it } from 'vitest';
import firstBidFile from '../bid/first-bid.json';
import { type Moves, tryBid } from './try-bid';

const bid = bidSchema.parse(firstBidFile);
const at = (time: string) => Date.parse(time);

function statusOf(promiseId: string, moves: Moves, from: Bid = bid) {
  return tryBid(from, moves).promises.find(({ id }) => id === promiseId)?.kind;
}

function brokenBy(moves: Moves): string[] {
  return tryBid(bid, moves)
    .promises.filter(({ kind }) => kind === 'broken')
    .map(({ id }) => id);
}

function workingRange(sliderId: string, moves: Moves = {}) {
  return tryBid(bid, moves).sliders.find(({ id }) => id === sliderId)?.working;
}

function withFact(factId: string, pounds: number): Bid {
  const facts = bid.facts.map((fact) =>
    fact.id === factId ? { ...fact, value: money(pounds) } : fact,
  );
  return { ...bid, facts };
}

describe('try to break it', () => {
  it('starts with every suggested answer approved', () => {
    const { promises } = tryBid(bid, {});

    expect(promises).toHaveLength(8);
    expect(promises.every(({ kind }) => kind === 'safe')).toBe(true);
    expect(promises.flatMap(({ reasons }) => reasons)).toEqual([]);
  });

  it.each([
    ['our price is too high', { price: 241_000 }, ['price']],
    ['our price is below our lowest price', { price: 209_000 }, ['price']],
    ['our sales are too low', { 'yearly-sales': 1_145_000 }, ['price']],
    ['our insurance is too low', { 'cyber-insurance': 990_000 }, ['insurance']],
    ['our credit score is not above 50', { 'credit-score': 50 }, ['finance']],
    ['the team is not free', { 'team-free-from': at('2027-04-02T00:00:00Z') }, ['start']],
    ['the bid is late', { 'send-time': at('2027-01-22T13:00:00Z') }, ['deadline']],
  ])('breaks only the promise that it hits when %s', (_, moves, broken) => {
    expect(brokenBy(moves)).toEqual(broken);
  });

  it('keeps every promise at the last value that works', () => {
    expect(
      brokenBy({
        price: 240_000,
        'credit-score': 51,
        'team-free-from': at('2027-04-01T00:00:00Z'),
        'send-time': at('2027-01-22T12:00:00Z'),
      }),
    ).toEqual([]);
  });

  it('asks for a new look when a fact changes and no check fails', () => {
    expect(statusOf('price', { price: 235_000 })).toBe('checkAgain');
    expect(statusOf('team', { price: 235_000 })).toBe('safe');
  });

  it('is safe again when the value comes back', () => {
    expect(statusOf('price', { price: 230_000 })).toBe('safe');
  });

  it('shows the range that works and moves it with the other facts', () => {
    expect(workingRange('price')).toEqual({ from: 210_000, to: 240_000 });
    expect(workingRange('price', { 'yearly-sales': 1_100_000 })).toEqual({
      from: 210_000,
      to: 220_000,
    });
    expect(workingRange('price', { 'yearly-sales': 1_000_000 })).toBeNull();
    expect(workingRange('yearly-sales')).toEqual({ from: 1_150_000, to: 2_000_000 });
    expect(workingRange('credit-score', { price: 300_000 })).toEqual({ from: 51, to: 100 });
    expect(workingRange('send-time')?.to).toBe(at('2027-01-22T12:00:00Z'));
  });

  it('shows the words of the buyer about another way', () => {
    const { promises } = tryBid(bid, { 'cyber-insurance': 0, price: 300_000 });
    const otherWayOf = (promiseId: string) => promises.find(({ id }) => id === promiseId)?.otherWay;

    expect(otherWayOf('insurance')).toContain('prior to the award of the contract');
    expect(otherWayOf('price')).toBeNull();
    expect(otherWayOf('finance')).toBeNull();
  });

  it('explains a date in the words that people use for dates', () => {
    const { promises, sources } = tryBid(bid, { 'team-free-from': at('2027-04-10T00:00:00Z') });
    const start = promises.find(({ id }) => id === 'start');

    expect(start?.kind).toBe('broken');
    expect(start?.reasons.map((reason) => formatReason(reason, sources))).toEqual([
      'Contract start must be on or after 10 April 2027.',
    ]);
  });

  it('never calls a question safe or broken before somebody answers it', () => {
    const promises = bid.promises.map((promise) => ({
      ...promise,
      wording: { ...promise.wording, sentence: '' },
      draft: null,
    }));

    expect(statusOf('price', {}, { ...bid, promises })).toBe('notWritten');
    expect(statusOf('price', { price: 300_000 }, { ...bid, promises })).toBe('notWritten');
  });

  it('writes the tried value into the title', () => {
    expect(tryBid(bid, { price: 235_000 }).promises[0]?.title).toBe('Our price is 235,000 GBP');
  });

  it('can always go back to a fact that is outside of the usual range', () => {
    const [slider] = tryBid(withFact('price', 5_000_500), {}).sliders;

    expect(slider).toMatchObject({ start: 5_000_500, max: 5_000_500, min: 150_500 });
    expect(statusOf('price', {}, withFact('price', 5_000_500))).toBe('broken');
  });

  it('leaves the real bid as it is', () => {
    const before = structuredClone(bid);

    tryBid(bid, { price: 300_000, 'cyber-insurance': 0 });

    expect(bid).toEqual(before);
  });
});
