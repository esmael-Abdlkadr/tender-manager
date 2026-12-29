import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { compare } from './check.js';
import { promiseStatus } from './promise-status.js';
import { money, type Source, type Sources, text } from './sources.js';
import { type Wording, withCurrentVersions } from './wording.js';

const now = new Date('2026-12-15T16:00:00Z');

function priceSources({ pounds = 230_000, ruleVersion = 1 } = {}): Sources {
  const sources: Source[] = [
    { id: 'quality-and-price', version: ruleVersion, value: text('55% quality, 45% price') },
    { id: 'yearly-sales', version: 1, value: money(1_200_000) },
    { id: 'price', version: 1, value: money(pounds) },
  ];
  return new Map(sources.map((source) => [source.id, source]));
}

const priceWording: Wording = withCurrentVersions(
  {
    sentence: 'Our price is {price}.',
    checks: [compare('yearly-sales', 'atLeast', 'price', 5)],
    sourceVersions: { 'quality-and-price': 1 },
  },
  priceSources(),
);

function statusOf(sources: Sources, change: Partial<Wording> = {}, isApproved = true) {
  return promiseStatus({ wording: { ...priceWording, ...change }, isApproved }, sources, now);
}

describe('promiseStatus', () => {
  it('is safe when nothing changed, and says why', () => {
    expect(statusOf(priceSources())).toEqual({
      kind: 'safe',
      reasons: [
        { kind: 'sourceUnchanged', sourceId: 'quality-and-price' },
        { kind: 'sourceUnchanged', sourceId: 'price' },
        { kind: 'sourceUnchanged', sourceId: 'yearly-sales' },
      ],
    });
  });

  it('asks to check again when a rule changed after the approval', () => {
    expect(statusOf(priceSources({ ruleVersion: 2 }))).toEqual({
      kind: 'checkAgain',
      reasons: [{ kind: 'sourceChanged', sourceId: 'quality-and-price' }],
    });
  });

  it.each([
    [240_000, 'safe'],
    [240_001, 'broken'],
  ])('with a price of %i pounds it is %s', (pounds, kind) => {
    expect(statusOf(priceSources({ pounds })).kind).toBe(kind);
  });

  it('is broken first, even when a rule also changed', () => {
    expect(statusOf(priceSources({ pounds: 300_000, ruleVersion: 2 })).kind).toBe('broken');
  });

  it('is never safe when information is missing', () => {
    const { kind, reasons } = statusOf(new Map());

    expect(kind).toBe('checkAgain');
    expect(reasons).toContainEqual({ kind: 'sourceMissing', sourceId: 'yearly-sales' });
  });

  it('is never safe while a limit of a rule has no check', () => {
    const rule: Source = {
      id: 'quality-and-price',
      version: 1,
      value: text('Two limits'),
      quotes: ['Yearly sales', 'Profit'].map((subject) => ({
        limit: { subject, operator: 'above', amount: 0 },
      })),
    };
    const sources = new Map([...priceSources(), [rule.id, rule]]);
    const checkSales = compare('yearly-sales', 'above', money(0));
    const reasons = [{ kind: 'limitNotChecked', sourceId: rule.id }];

    expect(statusOf(sources)).toEqual({ kind: 'checkAgain', reasons });
    expect(statusOf(sources, { checks: [checkSales] })).toEqual({ kind: 'checkAgain', reasons });
    expect(
      statusOf(sources, { checks: [checkSales, compare('price', 'above', money(0))] }).kind,
    ).toBe('safe');
  });

  it('counts a comparison with the rule itself as a check of its limit', () => {
    const limit = (amount: number) => ({
      limit: { subject: 'Yearly sales', operator: 'atLeast' as const, amount },
    });
    const ruleWith = (amount: number): Source => ({
      id: 'sales-limit',
      version: 1,
      value: money(1_000_000),
      quotes: [limit(amount)],
    });
    const wording = {
      sourceVersions: { 'sales-limit': 1, 'yearly-sales': 1, price: 1 },
      checks: [compare('yearly-sales', 'atLeast', 'sales-limit')],
    };
    const statusWith = (rule: Source) =>
      statusOf(new Map([...priceSources(), [rule.id, rule]]), wording).kind;

    expect(statusWith(ruleWith(1_000_000))).toBe('safe');
    expect(statusWith(ruleWith(900_000))).toBe('checkAgain');
  });

  it('is never safe with a number that no fact gives', () => {
    expect(statusOf(priceSources(), { sentence: 'Our price is 230,000 GBP.' })).toEqual({
      kind: 'checkAgain',
      reasons: [{ kind: 'numberWithoutSource', number: '230,000' }],
    });
  });

  it('is never safe when the sentence shows a private fact', () => {
    const lowestPrice = { id: 'lowest-price', version: 1, value: money(210_000), isPrivate: true };
    const sources = new Map([...priceSources(), [lowestPrice.id, lowestPrice]]);
    const checked = { checks: [compare('price', 'atLeast', 'lowest-price')] };
    const withCurrent = (change: Partial<Wording>) =>
      statusOf(sources, withCurrentVersions({ ...priceWording, ...change }, sources));

    expect(withCurrent(checked).kind).toBe('safe');
    expect(withCurrent({ sentence: 'We could ask {lowest-price}.' })).toEqual({
      kind: 'checkAgain',
      reasons: [{ kind: 'privateSource', sourceId: 'lowest-price' }],
    });
  });

  it('waits for approval when nobody approved it', () => {
    expect(statusOf(priceSources(), {}, false).kind).toBe('waitingForApproval');
  });

  it('opens a promise only when one of its own sources changed', () => {
    fc.assert(
      fc.property(fc.uniqueArray(fc.string({ minLength: 1 }), { minLength: 1 }), (changedIds) => {
        const before = priceSources();
        const after = new Map([
          ...before,
          ...changedIds.map((id): [string, Source] => [
            id,
            { id, version: 2, value: before.get(id)?.value ?? text('new') },
          ]),
        ]);
        const isHit = changedIds.some((id) => before.has(id));

        expect(statusOf(after).kind).toBe(isHit ? 'checkAgain' : 'safe');
      }),
      { examples: [[['quality-and-price']], [['somebody-else']], [['constructor']]] },
    );
  });
});
