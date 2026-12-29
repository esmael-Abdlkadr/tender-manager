import { randomUUID } from 'node:crypto';
import { setTimeout } from 'node:timers/promises';
import type { Bid, BidPromise, Fact } from '@tender/contract';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { insertFacts } from '../company/company.queries.js';
import { Database } from '../db/database.js';
import { startTestApp, type TestApp } from '../testing/test-app.js';
import { TestVisitor } from '../testing/test-visitor.js';
import { lockVisitor } from '../visitors/visitors.queries.js';

function findPromise({ promises }: Bid, promiseId: string): BidPromise {
  const promise = promises.find(({ id }) => id === promiseId);
  if (!promise) {
    throw new Error(`The bid has no promise "${promiseId}"`);
  }
  return promise;
}

describe('bids', () => {
  let testApp: TestApp;

  beforeAll(async () => {
    testApp = await startTestApp();
  });

  afterAll(() => testApp.app.close());

  it('opens only the promises that the change of 15 December hits', async () => {
    const visitor = await TestVisitor.start(testApp.url);

    const bid = await visitor.readBid();

    expect(bid.notice.publishedAt).toBe('2026-12-15T15:59:05.000Z');
    expect(bid.promises).toHaveLength(8);
    expect(bid.readiness).toEqual({
      isReady: false,
      openPromises: ['price', 'functions', 'finance'],
      unansweredRules: [],
      hasUnreadFile: true,
      hasNewerNotice: false,
    });
    expect(findPromise(bid, 'finance').status).toEqual({
      kind: 'checkAgain',
      reasons: [{ kind: 'sourceChanged', sourceId: 'finance-check' }],
    });
    expect(bid.unexplainedChanges).toEqual([]);
  });

  it('gives the page the same bid that it shows while the server sleeps', async () => {
    const visitor = await TestVisitor.start(testApp.url);

    const bid = { ...(await visitor.readBid()), id: '00000000-0000-4000-8000-000000000000' };

    await expect(`${JSON.stringify(bid, null, 2)}\n`).toMatchFileSnapshot(
      '../../../web/src/bid/first-bid.json',
    );
  });

  it('shows the old value next to every changed rule', async () => {
    const visitor = await TestVisitor.start(testApp.url);

    const { rules } = await visitor.readBid();

    const changed = rules.filter(({ before }) => before !== null);
    expect(changed.map(({ id, version }) => [id, version])).toEqual([
      ['finance-check', 2],
      ['quality-and-price', 2],
      ['software-functions', 2],
    ]);
  });

  it('is ready again after a person approves three sentences and reads the new file', async () => {
    const visitor = await TestVisitor.start(testApp.url);
    const bid = await visitor.readBid();

    for (const promiseId of bid.readiness.openPromises) {
      expect((await visitor.approve(bid, findPromise(bid, promiseId))).status).toBe(204);
    }

    const approved = await visitor.readBid();
    expect(approved.readiness).toMatchObject({ isReady: false, openPromises: [] });
    expect((await visitor.checkFile(bid, 'Only the marks are different.')).status).toBe(204);

    const after = await visitor.readBid();
    expect(after.readiness.isReady).toBe(true);
    expect(after.fileNews?.check?.note).toBe('Only the marks are different.');
    expect(after.promises.every(({ draft }) => draft === null)).toBe(true);
    expect(findPromise(after, 'finance').wording.sentence).toContain('{credit-score}');
  });

  it('shows the words of the buyer about the new file', async () => {
    const visitor = await TestVisitor.start(testApp.url);

    const { fileNews } = await visitor.readBid();

    expect(fileNews?.check).toBeNull();
    expect(fileNews?.quotes[0]).toBe(
      'An updated version of Document 1 (Instructions and Information) is published alongside this notice, with the changes highlighted in yellow.',
    );
  });

  it('saves what a person found in the new file only once', async () => {
    const visitor = await TestVisitor.start(testApp.url);
    const bid = await visitor.readBid();
    const oldNotice = { ...bid, notice: { ...bid.notice, id: '117000-2026' } };

    expect((await visitor.checkFile(oldNotice, 'The marks.')).status).toBe(409);
    expect((await visitor.checkFile(bid, '   ')).status).toBe(400);
    expect((await visitor.checkFile(bid, 'The marks.')).status).toBe(204);
    expect((await visitor.checkFile(bid, 'Nothing.')).status).toBe(409);
    expect((await visitor.readBid()).fileNews?.check?.note).toBe('The marks.');
  });

  it('keeps the words that the person wrote', async () => {
    const visitor = await TestVisitor.start(testApp.url);
    const bid = await visitor.readBid();
    const sentence = 'Our credit score is {credit-score}, so we pass.';

    await visitor.approve(bid, findPromise(bid, 'finance'), { sentence });

    const { status, wording } = findPromise(await visitor.readBid(), 'finance');
    expect(wording.sentence).toBe(sentence);
    expect(status.kind).toBe('safe');
  });

  it.each([
    ['a number that no fact gives', 'Our price is 199,000 GBP.', 'numberWithoutSource'],
    ['our private lowest price', 'We could ask {lowest-price}.', 'privateSource'],
    ['a fact that does not exist', 'Our price is {secret-price}.', 'sourceMissing'],
    ['a place that is written wrong', 'Our price is {our price}.', 'sourceMissing'],
  ])('refuses %s', async (_, sentence, reason) => {
    const visitor = await TestVisitor.start(testApp.url);
    const bid = await visitor.readBid();

    const response = await visitor.approve(bid, findPromise(bid, 'price'), { sentence });

    expect(response.status).toBe(422);
    expect(await response.json()).toMatchObject({
      status: { kind: 'checkAgain', reasons: [{ kind: reason }] },
    });
    expect((await visitor.readBid()).readiness).toEqual(bid.readiness);
  });

  it('refuses an approval that comes after a fact changed', async () => {
    const visitor = await TestVisitor.start(testApp.url);
    const bid = await visitor.readBid();
    const newScore = { version: 1, value: { kind: 'number', amount: 55 } };
    await visitor.sendJson('PUT', 'facts/credit-score', newScore);

    expect((await visitor.approve(bid, findPromise(bid, 'finance'))).status).toBe(409);

    const current = await visitor.readBid();
    expect((await visitor.approve(current, findPromise(current, 'finance'))).status).toBe(204);
  });

  it('waits for a fact that is being saved, then refuses the old approval', async () => {
    const visitor = await TestVisitor.start(testApp.url);
    const bid = await visitor.readBid();
    const score: Fact = {
      id: 'credit-score',
      title: 'Credit score',
      version: 2,
      value: { kind: 'number', amount: 55 },
      isPrivate: false,
    };

    const { approval } = await testApp.app.get(Database).asVisitor(visitor.id, async (tx) => {
      await lockVisitor(tx, visitor.id);
      const waiting = visitor.approve(bid, findPromise(bid, 'finance'));
      await Promise.race([waiting, setTimeout(200)]);
      await insertFacts(tx, visitor.id, [score]);
      return { approval: waiting };
    });

    expect((await approval).status).toBe(409);
  });

  it('accepts the same approval only once', async () => {
    const visitor = await TestVisitor.start(testApp.url);
    const bid = await visitor.readBid();
    const promise = findPromise(bid, 'price');

    expect((await visitor.approve(bid, promise)).status).toBe(204);
    expect((await visitor.approve(bid, promise)).status).toBe(409);
  });

  it('refuses an approval from before a replay, even with the same versions', async () => {
    const visitor = await TestVisitor.start(testApp.url);
    const priceOf = (pounds: number) => ({
      version: 1,
      value: { kind: 'money', pence: pounds * 100 },
    });
    await visitor.sendJson('PUT', 'facts/price', priceOf(235_000));
    const oldTab = await visitor.readBid();

    await visitor.replay();
    await visitor.sendJson('PUT', 'facts/price', priceOf(215_000));

    expect((await visitor.approve(oldTab, findPromise(oldTab, 'price'))).status).toBe(409);
  });

  it('refuses an approval of a suggestion that the person did not see', async () => {
    const visitor = await TestVisitor.start(testApp.url);
    const bid = await visitor.readBid();
    const finance = findPromise(bid, 'finance');

    for (const draftAnsweredAt of [null, '2026-12-01T10:00:00.000Z']) {
      expect((await visitor.approve(bid, finance, { draftAnsweredAt })).status).toBe(409);
    }
    expect((await visitor.approve(bid, finance)).status).toBe(204);
  });

  it('checks the limits of the buyer for every sentence', async () => {
    const visitor = await TestVisitor.start(testApp.url);
    const newScore = { version: 1, value: { kind: 'number', amount: 40 } };
    await visitor.sendJson('PUT', 'facts/credit-score', newScore);
    const bid = await visitor.readBid();
    const finance = findPromise(bid, 'finance');

    for (const sentence of [finance.wording.sentence, 'We meet all five limits.']) {
      const response = await visitor.approve(bid, finance, { sentence });
      expect(response.status).toBe(422);
      expect(await response.json()).toMatchObject({ status: { kind: 'broken' } });
    }
  });

  it('starts the story again, with the first facts', async () => {
    const visitor = await TestVisitor.start(testApp.url);
    const bid = await visitor.readBid();
    await visitor.approve(bid, findPromise(bid, 'price'));
    const lowSales = { version: 1, value: { kind: 'money', pence: 100 } };
    await visitor.sendJson('PUT', 'facts/yearly-sales', lowSales);
    await visitor.checkFile(bid, 'Nothing.');

    await visitor.replay();

    expect(await visitor.readBid()).toEqual({ ...bid, round: 2 });
  });

  it('never shows or changes the bid of another visitor', async () => {
    const alice = await TestVisitor.start(testApp.url);
    const bob = await TestVisitor.start(testApp.url);
    const bid = await alice.readBid();

    expect((await bob.request(`bids/${alice.bidId}`)).status).toBe(404);
    expect((await bob.replay(alice.bidId)).status).toBe(404);
    expect((await bob.approve(bid, findPromise(bid, 'price'))).status).toBe(404);
    expect((await bob.checkFile(bid, 'Nothing.')).status).toBe(404);
    expect(await alice.readBid()).toEqual(bid);
  });

  it.each([
    ['a request without a visit', undefined, 401],
    ['a request with missing parts', { sentence: 'Hello' }, 400],
  ])('refuses %s', async (_, body, status) => {
    const visitor = await TestVisitor.start(testApp.url);
    const path = `bids/${randomUUID()}/promises/price/approve`;

    const response = body
      ? await visitor.sendJson('POST', path, body)
      : await fetch(`${testApp.url}/api/${path}`, { method: 'POST' });

    expect(response.status).toBe(status);
  });
});
