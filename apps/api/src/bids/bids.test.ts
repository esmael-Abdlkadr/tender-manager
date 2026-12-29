import { randomUUID } from 'node:crypto';
import { setTimeout } from 'node:timers/promises';
import type { Bid, BidPromise, Fact } from '@tender/contract';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { insertFacts } from '../company/company.queries.js';
import { Database } from '../db/database.js';
import { startTestApp, type TestApp } from '../testing/test-app.js';
import { TestVisitor } from '../testing/test-visitor.js';
import { lockVisitor } from '../visitors/visitors.queries.js';

function findPromise({ promises }: Bid, title: string): BidPromise {
  const promise = promises.find((item) => item.title === title);
  if (!promise) {
    throw new Error(`The bid has no promise "${title}"`);
  }
  return promise;
}

function openTitles({ promises }: Bid): string[] {
  return promises.filter(({ status }) => status.kind !== 'safe').map(({ title }) => title);
}

const price = 'Our price is {price}';
const functions = 'Our software has all needed functions';
const finance = 'We pass the finance check';

describe('bids', () => {
  let testApp: TestApp;

  beforeAll(async () => {
    testApp = await startTestApp();
  });

  afterAll(() => testApp.app.close());

  it('starts ready, at the first notice of 10 December', async () => {
    const visitor = await TestVisitor.start(testApp.url);

    const bid = await visitor.readBid();

    expect(bid.notice.publishedAt).toBe('2026-12-10T11:41:26.000Z');
    expect(bid.promises).toHaveLength(8);
    expect(bid.readiness).toEqual({ isReady: true, openPromises: [], unansweredRules: [] });
  });

  it('opens only the promises that the change of 15 December hits', async () => {
    const visitor = await TestVisitor.start(testApp.url);

    expect((await visitor.replay()).status).toBe(204);

    const bid = await visitor.readBid();
    expect(bid.notice.publishedAt).toBe('2026-12-15T15:59:05.000Z');
    expect(openTitles(bid)).toEqual([price, functions, finance]);
    expect(findPromise(bid, finance).status).toEqual({
      kind: 'checkAgain',
      reasons: [{ kind: 'sourceChanged', sourceId: 'finance-check' }],
    });
    expect(bid.unexplainedChanges).toEqual([]);
  });

  it('shows the old value next to every changed rule', async () => {
    const visitor = await TestVisitor.startAfterBuyerChange(testApp.url);

    const { rules } = await visitor.readBid();

    const changed = rules.filter(({ before }) => before !== null);
    expect(changed.map(({ id, version }) => [id, version])).toEqual([
      ['finance-check', 2],
      ['quality-and-price', 2],
      ['software-functions', 2],
    ]);
  });

  it('is ready again after a person approves the three sentences', async () => {
    const visitor = await TestVisitor.startAfterBuyerChange(testApp.url);
    const bid = await visitor.readBid();

    for (const title of [price, functions, finance]) {
      expect((await visitor.approve(bid, findPromise(bid, title))).status).toBe(204);
    }

    const after = await visitor.readBid();
    expect(after.readiness.isReady).toBe(true);
    expect(after.promises.every(({ draft }) => draft === null)).toBe(true);
    expect(findPromise(after, finance).wording.sentence).toContain('{credit-score}');
  });

  it('keeps the words that the person wrote', async () => {
    const visitor = await TestVisitor.startAfterBuyerChange(testApp.url);
    const bid = await visitor.readBid();
    const sentence = 'Our credit score is {credit-score}, so we pass.';

    await visitor.approve(bid, findPromise(bid, finance), { sentence });

    const { status, wording } = findPromise(await visitor.readBid(), finance);
    expect(wording.sentence).toBe(sentence);
    expect(status.kind).toBe('safe');
  });

  it.each([
    ['a number that no fact gives', 'Our price is 199,000 GBP.', 'numberWithoutSource'],
    ['a fact that does not exist', 'Our price is {secret-price}.', 'sourceMissing'],
  ])('refuses %s', async (_, sentence, reason) => {
    const visitor = await TestVisitor.startAfterBuyerChange(testApp.url);
    const bid = await visitor.readBid();

    const response = await visitor.approve(bid, findPromise(bid, price), { sentence });

    expect(response.status).toBe(422);
    expect(await response.json()).toMatchObject({
      status: { kind: 'checkAgain', reasons: [{ kind: reason }] },
    });
    expect(openTitles(await visitor.readBid())).toContain(price);
  });

  it('refuses an approval that comes after a fact changed', async () => {
    const visitor = await TestVisitor.startAfterBuyerChange(testApp.url);
    const bid = await visitor.readBid();
    const newScore = { version: 1, value: { kind: 'number', amount: 55 } };
    await visitor.sendJson('PUT', 'facts/credit-score', newScore);

    expect((await visitor.approve(bid, findPromise(bid, finance))).status).toBe(409);

    const current = await visitor.readBid();
    expect((await visitor.approve(current, findPromise(current, finance))).status).toBe(204);
  });

  it('waits for a fact that is being saved, then refuses the old approval', async () => {
    const visitor = await TestVisitor.startAfterBuyerChange(testApp.url);
    const bid = await visitor.readBid();
    const score: Fact = {
      id: 'credit-score',
      title: 'Credit score',
      version: 2,
      value: { kind: 'number', amount: 55 },
    };

    const { approval } = await testApp.app.get(Database).asVisitor(visitor.id, async (tx) => {
      await lockVisitor(tx, visitor.id);
      const waiting = visitor.approve(bid, findPromise(bid, finance));
      await Promise.race([waiting, setTimeout(200)]);
      await insertFacts(tx, visitor.id, [score]);
      return { approval: waiting };
    });

    expect((await approval).status).toBe(409);
  });

  it('accepts the same approval only once', async () => {
    const visitor = await TestVisitor.startAfterBuyerChange(testApp.url);
    const bid = await visitor.readBid();
    const promise = findPromise(bid, price);

    expect((await visitor.approve(bid, promise)).status).toBe(204);
    expect((await visitor.approve(bid, promise)).status).toBe(409);
  });

  it('starts the story again, with the first facts', async () => {
    const visitor = await TestVisitor.startAfterBuyerChange(testApp.url);
    const bid = await visitor.readBid();
    await visitor.approve(bid, findPromise(bid, price));
    const lowSales = { version: 1, value: { kind: 'money', pence: 100 } };
    await visitor.sendJson('PUT', 'facts/yearly-sales', lowSales);

    await visitor.replay();

    const again = await visitor.readBid();
    expect(openTitles(again)).toEqual([price, functions, finance]);
    expect(again.facts).toEqual(bid.facts);
  });

  it('never shows or changes the bid of another visitor', async () => {
    const alice = await TestVisitor.startAfterBuyerChange(testApp.url);
    const bob = await TestVisitor.start(testApp.url);
    const bid = await alice.readBid();

    expect((await bob.request(`bids/${alice.bidId}`)).status).toBe(404);
    expect((await bob.replay(alice.bidId)).status).toBe(404);
    expect((await bob.approve(bid, findPromise(bid, price))).status).toBe(404);
    expect(await alice.readBid()).toEqual(bid);
  });

  it.each([
    ['a request without a visit', undefined, 401],
    ['a request with missing parts', { sentence: 'Hello' }, 400],
  ])('refuses %s', async (_, body, status) => {
    const visitor = await TestVisitor.start(testApp.url);
    const path = `promises/${randomUUID()}/approve`;

    const response = body
      ? await visitor.sendJson('POST', path, body)
      : await fetch(`${testApp.url}/api/${path}`, { method: 'POST' });

    expect(response.status).toBe(status);
  });
});
