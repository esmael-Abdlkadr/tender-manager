import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { type Check, compare, runCheck } from './check.js';
import { applyMoves, findRescue, type Helper, type Move, type RescueInput } from './rescue.js';
import { instant, money, number, type Source, type Value } from './sources.js';

const now = new Date('2026-12-15T12:00:00Z');
const april = instant('2027-04-01T00:00:00+01:00');
const lateApril = instant('2027-04-10T00:00:00+01:00');

const helpers: Record<string, Helper> = {
  price: 'us',
  'team-free-from': 'team',
  'cyber-insurance': 'team',
  'contract-start': 'buyer',
};

const startCheck = compare('contract-start', 'atLeast', 'team-free-from');
const insuranceCheck = compare('cyber-insurance', 'atLeast', 'insurance-limit');
const priceChecks = [
  compare('yearly-sales', 'atLeast', 'price', 5),
  compare('price', 'atLeast', 'lowest-price'),
];

function rescue(
  checks: Record<string, readonly Check[]>,
  values: Record<string, Value>,
  change: Partial<RescueInput> = {},
) {
  const input: RescueInput = {
    now,
    otherWays: new Set(),
    refused: [],
    whoChanges: (sourceId) => helpers[sourceId] ?? null,
    promises: Object.entries(checks).map(([id, own]) => ({
      id,
      wording: { sentence: id, checks: own, sourceVersions: {} },
    })),
    sources: new Map(
      Object.entries(values).map(([id, value]): [string, Source] => [
        id,
        { id, value, version: 1 },
      ]),
    ),
    ...change,
  };
  return { input, ...findRescue(input) };
}

const movesOf = ({ plans }: { plans: readonly { moves: readonly Move[] }[] }) =>
  plans.map(({ moves }) => moves);

describe('findRescue', () => {
  it('has nothing to do when no check fails', () => {
    const { plans, tried } = rescue(
      { start: [startCheck] },
      { 'contract-start': april, 'team-free-from': april },
    );
    expect({ plans, tried }).toEqual({ plans: [], tried: 0 });
  });

  it('asks the team or the buyer when the start is too early', () => {
    const found = rescue(
      { start: [startCheck] },
      { 'contract-start': april, 'team-free-from': lateApril },
    );
    expect(movesOf(found)).toEqual([
      [{ kind: 'change', by: 'buyer', sourceId: 'contract-start', value: lateApril }],
      [{ kind: 'change', by: 'team', sourceId: 'team-free-from', value: april }],
    ]);
  });

  it('does not ask again for something that a person refused', () => {
    const found = rescue(
      { start: [startCheck] },
      { 'contract-start': april, 'team-free-from': lateApril },
      { refused: [{ sourceId: 'team-free-from', value: april, offer: null }] },
    );
    expect(movesOf(found)).toEqual([
      [{ kind: 'change', by: 'buyer', sourceId: 'contract-start', value: lateApril }],
    ]);
  });

  it('asks for a smaller step after a no, and never for a bigger one', () => {
    const refused = [{ sourceId: 'team-free-from', value: april, offer: null }];
    const teamMoves = (start: Value) =>
      movesOf(
        rescue(
          { start: [startCheck] },
          { 'contract-start': start, 'team-free-from': lateApril },
          { refused },
        ),
      )
        .flat()
        .filter((move) => move.kind === 'change' && move.by === 'team');

    const middle = instant('2027-04-08T00:00:00+01:00');
    expect(teamMoves(middle)).toMatchObject([{ sourceId: 'team-free-from', value: middle }]);
    expect(teamMoves(instant('2027-03-25T00:00:00Z'))).toEqual([]);
  });

  it('never asks for more than a person offered', () => {
    const offer = instant('2027-04-05T00:00:00+01:00');
    const may = instant('2027-05-01T00:00:00+01:00');
    const refused = [{ sourceId: 'contract-start', value: may, offer }];
    const plansFrom = (freeFrom: Value) =>
      movesOf(
        rescue(
          { start: [startCheck] },
          { 'contract-start': april, 'team-free-from': freeFrom },
          { refused },
        ),
      );

    expect(plansFrom(lateApril)).toEqual([
      [{ kind: 'change', by: 'team', sourceId: 'team-free-from', value: april }],
    ]);
    expect(plansFrom(offer)).toContainEqual([
      { kind: 'change', by: 'buyer', sourceId: 'contract-start', value: offer },
    ]);
  });

  it('lowers the price only when it stays above our lowest price', () => {
    const values = { price: money(230_000), 'lowest-price': money(210_000) };
    expect(
      movesOf(rescue({ price: priceChecks }, { ...values, 'yearly-sales': money(1_100_000) })),
    ).toEqual([[{ kind: 'change', by: 'us', sourceId: 'price', value: money(220_000) }]]);
    expect(
      rescue({ price: priceChecks }, { ...values, 'yearly-sales': money(1_000_000) }).plans,
    ).toEqual([]);
  });

  it('puts the other way of the buyer before a question to the team', () => {
    const found = rescue(
      { insurance: [insuranceCheck] },
      { 'cyber-insurance': money(1_000_000), 'insurance-limit': money(2_000_000) },
      { otherWays: new Set(['insurance-limit']) },
    );
    expect(movesOf(found)).toEqual([
      [{ kind: 'otherWay', promiseId: 'insurance', ruleId: 'insurance-limit' }],
      [{ kind: 'change', by: 'team', sourceId: 'cyber-insurance', value: money(2_000_000) }],
    ]);
  });

  it('puts moves together when more than one promise is broken', () => {
    const { plans, tried } = rescue(
      { start: [startCheck], price: priceChecks },
      {
        'contract-start': april,
        'team-free-from': lateApril,
        price: money(230_000),
        'lowest-price': money(210_000),
        'yearly-sales': money(1_100_000),
      },
    );
    expect(plans.map(({ moves }) => moves.length)).toEqual([2, 2]);
    expect(tried).toBe(5);
  });

  it('gives only plans that really work', () => {
    fc.assert(
      fc.property(
        fc.record({
          price: fc.integer({ min: 1, max: 400_000 }),
          lowest: fc.integer({ min: 1, max: 400_000 }),
          sales: fc.integer({ min: 1, max: 2_000_000 }),
          cover: fc.integer({ min: 0, max: 3_000_000 }),
          limit: fc.integer({ min: 0, max: 3_000_000 }),
        }),
        ({ cover, limit, lowest, price, sales }) => {
          const checks = [...priceChecks, insuranceCheck];
          const { input, plans } = rescue(
            { all: checks },
            {
              price: money(price),
              'lowest-price': money(lowest),
              'yearly-sales': money(sales),
              'cyber-insurance': money(cover),
              'insurance-limit': money(limit),
            },
          );
          for (const { moves } of plans) {
            const sources = applyMoves(input.sources, moves);
            expect(checks.map((check) => runCheck(check, sources, now))).toEqual([
              'passed',
              'passed',
              'passed',
            ]);
          }
        },
      ),
    );
  });

  it('does not change a number that nobody can change', () => {
    const found = rescue(
      { finance: [compare('credit-score', 'above', number(70))] },
      { 'credit-score': number(62) },
    );
    expect(found.plans).toEqual([]);
  });
});
