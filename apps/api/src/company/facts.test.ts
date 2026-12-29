import type { Bid, BidPromise } from '@tender/contract';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { startTestApp, type TestApp } from '../testing/test-app.js';
import { TestVisitor } from '../testing/test-visitor.js';

function pounds(amount: number) {
  return { version: 1, value: { kind: 'money', pence: amount * 100 } };
}

function amountOf(amount: number) {
  return { version: 1, value: { kind: 'number', amount } };
}

describe('PUT /api/facts/:id', () => {
  let testApp: TestApp;
  let visitor: TestVisitor;

  beforeAll(async () => {
    testApp = await startTestApp();
  });

  beforeEach(async () => {
    visitor = await TestVisitor.start(testApp.url);
  });

  afterAll(() => testApp.app.close());

  async function readPricePromise(): Promise<BidPromise | undefined> {
    const { promises } = await visitor.readBid();
    return promises.find(({ id }) => id === 'price');
  }

  it.each([
    [240_000, 'checkAgain'],
    [240_001, 'broken'],
  ])('with a price of %i pounds the promise is %s', async (amount, kind) => {
    expect((await visitor.sendJson('PUT', 'facts/price', pounds(amount))).status).toBe(200);

    expect((await readPricePromise())?.status.kind).toBe(kind);
  });

  it('touches no other promise', async () => {
    const before = await visitor.readBid();

    await visitor.sendJson('PUT', 'facts/yearly-sales', pounds(1));

    const after = await visitor.readBid();
    const others = ({ promises }: Bid) => promises.filter(({ id }) => id !== 'price');
    expect(others(after)).toEqual(others(before));
  });

  it('refuses a change to an old version', async () => {
    await visitor.sendJson('PUT', 'facts/price', pounds(235_000));

    expect((await visitor.sendJson('PUT', 'facts/price', pounds(200_000))).status).toBe(409);
  });

  it('accepts a loss, because a company can have one', async () => {
    expect((await visitor.sendJson('PUT', 'facts/profit', pounds(-20_000))).status).toBe(200);
  });

  it('changes nothing when the value is the same', async () => {
    const before = await visitor.readBid();

    const response = await visitor.sendJson('PUT', 'facts/price', pounds(230_000));

    expect(await response.json()).toMatchObject({ id: 'price', version: 1 });
    expect(await visitor.readBid()).toEqual(before);
  });

  it.each([
    [
      'a broken character',
      'past-project',
      { version: 1, value: { kind: 'text', text: 'A\0B' } },
      400,
    ],
    ['another kind of value', 'price', amountOf(5), 422],
    ['a team of -5', 'team-size', amountOf(-5), 422],
    ['half a person', 'team-size', amountOf(2.5), 422],
    ['a credit score of 101', 'credit-score', amountOf(101), 422],
    ['a price below zero', 'price', pounds(-1), 422],
    ['half a penny', 'price', { version: 1, value: { kind: 'money', pence: 0.5 } }, 400],
    ['a fact that does not exist', 'nothing', pounds(1), 404],
  ])('refuses %s', async (_, factId, change, status) => {
    expect((await visitor.sendJson('PUT', `facts/${factId}`, change)).status).toBe(status);
  });
});
