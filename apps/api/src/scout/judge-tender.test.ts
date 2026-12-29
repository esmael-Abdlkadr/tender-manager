import type { Fact } from '@tender/contract';
import { demoFacts } from '@tender/demo';
import { money } from '@tender/engine';
import { describe, expect, it } from 'vitest';
import { readFirstTenders } from './first-tenders.js';
import type { FoundTenderRow } from './found-tender.js';
import { fitsGoal, judgeTender, judgeTenders } from './judge-tender.js';
import type { StrictRule } from './read-rules.js';

const found = (await readFirstTenders()).flatMap((news) =>
  news.kind === 'found' ? [news.tender] : [],
);

const salesTimesPrice: StrictRule = {
  title: 'Yearly sales',
  quote: 'a minimum annual turnover of 5 x the Overall contract price submitted',
  limit: { factId: 'yearly-sales', operator: 'atLeast', amount: 5, isTimesPrice: true },
  otherWay: null,
};

const highSales: StrictRule = {
  title: 'Yearly sales',
  quote: 'including a minimum annual turnover of £3 million.',
  limit: { factId: 'yearly-sales', operator: 'atLeast', amount: 3_000_000, isTimesPrice: false },
  otherWay: null,
};

const insurance: StrictRule = {
  title: 'Professional insurance',
  quote: 'Professional Indemnity Insurance: £2 million',
  limit: null,
  otherWay: null,
};

function readTender(buyer: string, rules: readonly StrictRule[] | null): FoundTenderRow {
  const tender = found.find((item) => item.buyer.toLowerCase().includes(buyer));
  if (!tender) {
    throw new Error(`${buyer} is not in the file`);
  }
  return { ...tender, rules, readTries: 0, isCancelled: false, announcedAt: null };
}

function withFact(id: string, pounds: number): Fact[] {
  return demoFacts.map((fact) => (fact.id === id ? { ...fact, value: money(pounds) } : fact));
}

describe('judging a tender', () => {
  it('finds the highest price that fits a rule about sales', () => {
    const { decision, rules } = judgeTender(
      readTender('first federation', [salesTimesPrice]),
      demoFacts,
      true,
    );

    expect(decision).toBe('bidIf');
    expect(rules.at(-1)).toEqual({
      title: 'Yearly sales',
      quote: salesTimesPrice.quote,
      result: 'path',
      requirement: 'Our yearly sales must be at least 5 × 350,000 GBP.',
      actual: '1,200,000 GBP',
      advice: 'Offer 240,000 GBP or less.',
    });
  });

  it('says do not bid when our lowest price is above the highest price that fits', () => {
    const tender = readTender('first federation', [salesTimesPrice]);
    const facts = withFact('lowest-price', 260_000);

    const { decision, rules } = judgeTender(tender, facts, true);

    expect(decision).toBe('doNotBid');
    expect(rules.at(-1)?.advice).toBe(
      'We could offer 240,000 GBP at most, and our lowest price is 260,000 GBP.',
    );
    expect(judgeTender(tender, facts, false).decision).toBe('bidIf');
  });

  it('says bid when every rule is met', () => {
    const tender = readTender('first federation', [salesTimesPrice]);

    expect(judgeTender(tender, withFact('yearly-sales', 1_750_000), true).decision).toBe('bid');
  });

  it('says do not bid when a rule fails and the buyer gives no other way', () => {
    const { decision, rules } = judgeTender(
      readTender('royal academy', [highSales, insurance]),
      demoFacts,
      false,
    );

    expect(decision).toBe('doNotBid');
    expect(rules.map(({ result }) => result)).toEqual(['path', 'notMet', 'unknown']);
    expect(rules[1]).toMatchObject({
      requirement: 'Our yearly sales must be at least 3,000,000 GBP.',
      actual: '1,200,000 GBP',
      advice: null,
    });
  });

  it('uses the words of the buyer about another way', () => {
    const tender = readTender('royal academy', [
      { ...highSales, otherWay: 'or equivalent financial information' },
    ]);

    const { decision, rules } = judgeTender(tender, demoFacts, false);

    expect(decision).toBe('bidIf');
    expect(rules.at(-1)?.advice).toBe(
      'The buyer also accepts: “or equivalent financial information”',
    );
  });

  it('never says bid while a rule needs the team', () => {
    const tender = readTender('first federation', [insurance]);

    const { decision, rules } = judgeTender(tender, demoFacts, false);

    expect(decision).toBe('bidIf');
    expect(rules.at(-1)?.advice).toBe('No company fact answers this. Ask the team.');
  });

  it('asks for the file when the notice has no rules', () => {
    expect(judgeTender(readTender('durham', []), demoFacts, false).decision).toBe('readFile');
    expect(judgeTender(readTender('durham', null), demoFacts, false).decision).toBe('notRead');
  });

  it('shows when the team must be free', () => {
    const { rules } = judgeTender(readTender('uk research', []), demoFacts, false);

    expect(rules).toEqual([
      {
        title: 'Start of the contract',
        quote: null,
        result: 'path',
        requirement: 'Our team is free from 1 March 2027.',
        actual: '1 February 2027',
        advice: 'Free the team by 1 February 2027.',
      },
    ]);
  });

  it('puts the best tenders first', () => {
    const tenders = [
      readTender('royal academy', [highSales]),
      readTender('oxford', []),
      readTender('durham', []),
      readTender('first federation', [salesTimesPrice]),
    ];

    expect(judgeTenders(tenders, demoFacts, null).map(({ decision }) => decision)).toEqual([
      'bidIf',
      'readFile',
      'readFile',
      'doNotBid',
    ]);
  });
});

describe('the goal', () => {
  const durham = readTender('durham', []);

  it.each([
    [{ about: '', words: '', maximumPounds: 120_000 }, true],
    [{ about: '', words: '', maximumPounds: 119_999 }, false],
    [{ about: '', words: 'Website, finance', maximumPounds: 500_000 }, true],
    [{ about: '', words: 'finance', maximumPounds: 500_000 }, false],
  ])('%j fits: %s', (goal, fits) => {
    expect(fitsGoal(durham, goal)).toBe(fits);
  });

  it('keeps a tender that does not say its value', () => {
    expect(
      fitsGoal({ ...durham, value: null }, { about: '', words: '', maximumPounds: 1000 }),
    ).toBe(true);
  });
});
