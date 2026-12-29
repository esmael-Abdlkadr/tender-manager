import { setTimeout } from 'node:timers/promises';
import type { Bid, BidPromise, Job } from '@tender/contract';
import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { Reply } from '../ai/language-model.js';
import { deleteBid, findPromiseId } from '../bids/bids.queries.js';
import { insertDemoBid } from '../bids/demo-bid.js';
import { deleteFacts } from '../company/company.queries.js';
import { Database } from '../db/database.js';
import { job as jobTable } from '../db/schema.js';
import { answered, FakeModel } from '../testing/fake-model.js';
import { startTestApp, type TestApp } from '../testing/test-app.js';
import { TestVisitor } from '../testing/test-visitor.js';
import { waitFor } from '../testing/wait-for.js';
import { lockVisitor } from '../visitors/visitors.queries.js';
import { insertJob } from './jobs.queries.js';

const nothingUnproven = answered({ unproven: [] });

function sentence(text: string): Reply {
  return answered({
    meaning: 'Price counts less now.',
    sentence: text,
    usesOtherWay: false,
    limitFacts: [],
  });
}

function findPromise({ promises }: Bid, promiseId: string): BidPromise {
  const promise = promises.find(({ id }) => id === promiseId);
  if (!promise) {
    throw new Error(`The bid has no promise "${promiseId}"`);
  }
  return promise;
}

describe('the agent writes a sentence', () => {
  const model = new FakeModel();
  let testApp: TestApp;
  let visitor: TestVisitor;

  beforeAll(async () => {
    testApp = await startTestApp({ models: [model] });
  });

  beforeEach(async () => {
    model.willReply();
    visitor = await TestVisitor.start(testApp.url);
  });

  afterAll(() => testApp.app.close());

  async function start(promiseId: string): Promise<Job> {
    const response = await visitor.askAgent(promiseId);
    expect(response.status).toBe(202);
    return (await response.json()) as Job;
  }

  async function finish({ id }: Job): Promise<Job> {
    return waitFor(async () => {
      const job = await visitor.readJob(id);
      expect(['done', 'failed']).toContain(job.state);
      return job;
    });
  }

  function changeFact(id: string, pence: number, version = 1): Promise<Response> {
    return visitor.sendJson('PUT', `facts/${id}`, { version, value: { kind: 'money', pence } });
  }

  it('saves the new sentence, and a person can approve it', async () => {
    model.willReply(
      sentence('We ask {price} for everything.'),
      answered({ unproven: ['for everything'] }),
    );

    expect(await finish(await start('price'))).toMatchObject({ state: 'done', failure: null });
    expect(model.questions).toHaveLength(2);
    expect(JSON.stringify(model.questions)).not.toMatch(/lowest|210,000/);

    const bid = await visitor.readBid();
    const promise = findPromise(bid, 'price');
    expect(promise.draft).toMatchObject({
      sentence: 'We ask {price} for everything.',
      unproven: ['for everything'],
      model: 'fake-model',
      isSavedAnswer: false,
    });
    expect((await visitor.approve(bid, promise)).status).toBe(204);
    expect(findPromise(await visitor.readBid(), 'price').status.kind).toBe('safe');
  });

  it('gives a second visitor the saved answer without a new call', async () => {
    model.willReply(sentence('The price is {price}, all included.'), nothingUnproven);
    await changeFact('price', 21_000_000);
    await finish(await start('price'));
    expect(model.questions).toHaveLength(2);

    visitor = await TestVisitor.start(testApp.url);
    await changeFact('price', 21_000_000);
    await finish(await start('price'));

    expect(model.questions).toHaveLength(2);
    expect(findPromise(await visitor.readBid(), 'price').draft?.isSavedAnswer).toBe(true);
  });

  it('runs one job when a person clicks two times', async () => {
    const reply = Promise.withResolvers<Reply>();
    model.willReply(reply.promise, nothingUnproven);
    await changeFact('price', 21_100_000);

    const [first, second] = await Promise.all([start('price'), start('price')]);
    expect(second.id).toBe(first.id);
    expect(findPromise(await visitor.readBid(), 'price').job?.id).toBe(first.id);

    reply.resolve(sentence('Everything costs {price}.'));
    expect((await finish(first)).state).toBe('done');
    expect(model.questions).toHaveLength(2);
  });

  it('never saves an answer that comes after a fact changed', async () => {
    const reply = Promise.withResolvers<Reply>();
    model.willReply(reply.promise, nothingUnproven);
    await changeFact('price', 21_200_000);
    const before = findPromise(await visitor.readBid(), 'price').draft;
    const job = await start('price');

    await waitFor(() => {
      expect(model.questions).toHaveLength(1);
    });
    await visitor.sendJson('PUT', 'facts/price', {
      version: 2,
      value: { kind: 'money', pence: 21_300_000 },
    });
    reply.resolve(sentence('We only ask {price}.'));

    expect(await finish(job)).toMatchObject({ state: 'failed', failure: 'tooLate' });
    expect(findPromise(await visitor.readBid(), 'price').draft).toEqual(before);
  });

  it('continues a job that a stopped server left behind', async () => {
    model.willReply(sentence('You pay {price}.'), nothingUnproven);
    await changeFact('price', 21_400_000);
    const database = testApp.app.get(Database);
    const jobId = await database.asVisitor(visitor.id, async (tx) => {
      const promiseId = await findPromiseId(tx, visitor.id, visitor.bidId, 'price');
      return insertJob(tx, visitor.id, promiseId ?? '');
    });
    const job: Job = { id: jobId ?? '', state: 'waiting', failure: null };

    expect(await visitor.readJob(job.id)).toEqual(job);
    expect(model.questions).toEqual([]);

    await database.asVisitor(visitor.id, (tx) =>
      tx
        .update(jobTable)
        .set({ touchedAt: sql`now() - interval '1 hour'` })
        .where(eq(jobTable.id, job.id)),
    );
    expect((await finish(job)).state).toBe('done');
    expect(findPromise(await visitor.readBid(), 'price').draft?.sentence).toBe('You pay {price}.');
  });

  it('answers a fact below the limit in the way that the buyer accepts', async () => {
    await changeFact('cyber-insurance', 50_000_000);
    expect(findPromise(await visitor.readBid(), 'insurance').status.kind).toBe('broken');

    await finish(await start('insurance'));

    const bid = await visitor.readBid();
    const promise = findPromise(bid, 'insurance');
    expect(model.questions).toEqual([]);
    expect(promise.draft).toMatchObject({ isSavedAnswer: true, checks: [{ isExcused: true }] });
    expect((await visitor.approve(bid, promise)).status).toBe(204);
    expect(findPromise(await visitor.readBid(), 'insurance').status.kind).toBe('safe');
  });

  it('forgets another way when the fact is good again', async () => {
    const original = findPromise(await visitor.readBid(), 'insurance').wording.sentence;
    await changeFact('cyber-insurance', 50_000_000);
    await finish(await start('insurance'));
    await changeFact('cyber-insurance', 100_000_000, 2);

    const good = await visitor.readBid();
    const promise = findPromise(good, 'insurance');
    expect((await visitor.approve(good, promise, { sentence: original })).status).toBe(204);

    await changeFact('cyber-insurance', 50_000_000, 3);
    const bad = await visitor.readBid();
    expect(findPromise(bad, 'insurance').status.kind).toBe('broken');
    expect((await visitor.approve(bad, findPromise(bad, 'insurance'))).status).toBe(422);
  });

  it('allows another way only with the words that say so', async () => {
    const original = findPromise(await visitor.readBid(), 'insurance').wording.sentence;
    await changeFact('cyber-insurance', 50_000_000);
    await finish(await start('insurance'));

    const bid = await visitor.readBid();
    const promise = findPromise(bid, 'insurance');
    expect((await visitor.approve(bid, promise, { sentence: original })).status).toBe(422);
    expect((await visitor.approve(bid, promise)).status).toBe(204);
  });

  it('forgets a failed try after the approval', async () => {
    model.willReply({ kind: 'busy' });
    await changeFact('price', 21_700_000);
    await finish(await start('price'));
    const bid = await visitor.readBid();
    expect(findPromise(bid, 'price').job?.failure).toBe('busy');

    expect((await visitor.approve(bid, findPromise(bid, 'price'))).status).toBe(204);

    expect(findPromise(await visitor.readBid(), 'price').job).toBeNull();
  });

  it('waits for a replay that is running', async () => {
    const { id, bidId } = visitor;

    const { asked } = await testApp.app.get(Database).asVisitor(id, async (tx) => {
      await lockVisitor(tx, id);
      const waiting = visitor.askAgent('price');
      await Promise.race([waiting, setTimeout(200)]);
      await deleteBid(tx, id, bidId);
      await deleteFacts(tx, id);
      await insertDemoBid(tx, id, { id: bidId, round: 2 });
      return { asked: waiting };
    });

    const response = await asked;
    expect(response.status).toBe(202);
    await finish((await response.json()) as Job);
  });

  it.each([
    ['busy', { kind: 'busy' } as const],
    ['noAnswer', sentence('Our price is 199,000 GBP.')],
  ])('keeps the old sentence and says %s', async (failure, reply) => {
    model.willReply(reply);
    await changeFact('price', 21_500_000);
    const before = findPromise(await visitor.readBid(), 'price').draft;

    const job = await finish(await start('price'));

    expect(job).toMatchObject({ state: 'failed', failure });
    const promise = findPromise(await visitor.readBid(), 'price');
    expect(promise.draft).toEqual(before);
    expect(promise.job).toEqual(job);
  });

  it('stops at the limit of one visitor', async () => {
    await changeFact('price', 21_600_000);
    const failures = [];
    for (let count = 0; count < 11; count += 1) {
      model.willReply({ kind: 'busy' });
      failures.push((await finish(await start('price'))).failure);
    }

    expect(failures).toEqual([...Array<string>(10).fill('busy'), 'limitReached']);
  });

  it('hides the job and the promise from another visitor', async () => {
    const job = await start('price');
    const other = await TestVisitor.start(testApp.url);

    expect((await other.request(`jobs/${job.id}`)).status).toBe(404);
    const path = `bids/${visitor.bidId}/promises/price/draft`;
    expect((await other.request(path, { method: 'POST' })).status).toBe(404);
    await finish(job);
  });
});

describe('without a key', () => {
  it('shows the saved sentences and says that the agent is not connected', async () => {
    const { app, url } = await startTestApp();
    const visitor = await TestVisitor.start(url);
    expect(findPromise(await visitor.readBid(), 'functions').draft?.isSavedAnswer).toBe(true);

    const { id } = (await (await visitor.askAgent('functions')).json()) as Job;

    await waitFor(async () => {
      expect(await visitor.readJob(id)).toMatchObject({ failure: 'notConnected' });
    });
    await app.close();
  });
});
