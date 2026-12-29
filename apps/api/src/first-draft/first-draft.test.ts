import { type ActivityEntry, type Bid, type BidPromise, jobSchema } from '@tender/contract';
import { demoPromises } from '@tender/demo';
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, inject, it } from 'vitest';
import { z } from 'zod';
import type { Question, Reply } from '../ai/language-model.js';
import { Database } from '../db/database.js';
import { firstDraft } from '../db/schema.js';
import { answered, FakeModel } from '../testing/fake-model.js';
import { startTestApp, type TestApp } from '../testing/test-app.js';
import { createTestDatabase, type TestDatabase } from '../testing/test-database.js';
import { TestVisitor } from '../testing/test-visitor.js';
import { waitFor } from '../testing/wait-for.js';

const answersSchema = z.object({
  answers: z.array(z.object({ questionId: z.string(), sentences: z.array(z.string()) })),
});
const changeNoticeId = '118818-2026';
const nothingUnproven = provedExcept();

function writtenAnswers(greeting: string): Reply {
  return answered({
    answers: demoPromises.map(({ id, sentence }) => ({
      questionId: id,
      meaning: 'This is the first thing that the buyer looks at.',
      sentence: `${greeting} ${sentence}`,
    })),
  });
}

function provedExcept(...unproven: string[]): (question: Question) => Reply {
  return ({ input }) => {
    const { answers } = answersSchema.parse(JSON.parse(input));
    return answered({
      claims: answers.flatMap(({ questionId, sentences }) =>
        sentences.map((sentence) => {
          const words = unproven.find((part) => sentence.includes(part));
          return { questionId, words: words ?? sentence, proof: words ? 'none' : 'no-claim' };
        }),
      ),
    });
  };
}

function findPromise({ promises }: Bid, promiseId: string): BidPromise {
  const promise = promises.find(({ id }) => id === promiseId);
  if (!promise) {
    throw new Error(`The bid has no promise "${promiseId}"`);
  }
  return promise;
}

describe('the agent writes the first draft', () => {
  const model = new FakeModel();
  let database: TestDatabase;
  let testApp: TestApp;
  let visitor: TestVisitor;
  let yearlySales = 120_000_000;

  beforeAll(async () => {
    database = await createTestDatabase(inject('databases').template);
    testApp = await startTestApp({ databaseUrl: database.app, models: [model] });
  });

  beforeEach(async () => {
    model.willReply();
    visitor = await TestVisitor.start(testApp.url);
    yearlySales += 100;
    await changeFact('yearly-sales', yearlySales);
  });

  afterAll(async () => {
    await testApp.app.close();
    await database.drop();
  });

  async function start(): Promise<void> {
    expect((await visitor.writeFirstDraft()).status).toBe(202);
  }

  async function finish(): Promise<Bid> {
    return waitFor(async () => {
      const bid = await visitor.readBid();
      expect(['done', 'failed']).toContain(bid.firstDraft?.state);
      return bid;
    });
  }

  async function approveAll(bid: Bid): Promise<Bid> {
    for (const promise of bid.promises) {
      expect((await visitor.approve(bid, promise)).status).toBe(204);
    }
    return visitor.readBid();
  }

  function changeFact(id: string, pence: number): Promise<Response> {
    return visitor.sendJson('PUT', `facts/${id}`, { version: 1, value: { kind: 'money', pence } });
  }

  it('answers every question of the first notice with two calls', async () => {
    model.willReply(writtenAnswers('Hello.'), provedExcept('all needed functions'));

    await start();
    const bid = await finish();

    expect(bid.firstDraft).toEqual({ state: 'done', failure: null });
    expect(bid.notice.publishedAt).toBe('2026-12-10T11:41:26.000Z');
    expect(bid.promises).toHaveLength(demoPromises.length);
    expect(bid.promises.map(({ status }) => status.kind)).toEqual(
      demoPromises.map(() => 'waitingForApproval'),
    );
    expect(findPromise(bid, 'price')).toMatchObject({
      question: 'What is your total price?',
      approvalVersion: 0,
      draft: { sentence: 'Hello. Our price is {price}.', unproven: [], isSavedAnswer: false },
    });
    expect(findPromise(bid, 'functions').draft?.unproven).toEqual(['all needed functions']);
    expect(model.questions).toHaveLength(2);
    expect(JSON.stringify(model.questions)).not.toMatch(/lowest|210,000/);
  });

  it('brings the change of 15 December only after a person approved every answer', async () => {
    model.willReply(writtenAnswers('Good day.'), nothingUnproven);
    await start();
    const draft = await finish();

    expect(draft.watch.newerNotice).toBeNull();
    expect(
      (await visitor.sendJson('POST', `bids/${visitor.bidId}/notice`, { noticeId: changeNoticeId }))
        .status,
    ).toBe(409);

    const approved = await approveAll(draft);
    expect(approved.readiness).toMatchObject({ isReady: false, openPromises: [] });
    expect(approved.watch.newerNotice).toMatchObject({ id: changeNoticeId, isRead: true });

    const change = { noticeId: changeNoticeId };
    expect((await visitor.sendJson('POST', `bids/${visitor.bidId}/notice`, change)).status).toBe(
      204,
    );
    const after = await visitor.readBid();
    expect(after.readiness.openPromises).toEqual(['price', 'functions', 'finance']);
    expect(findPromise(after, 'team').wording.sentence).toBe(
      'Good day. Our team of {team-size} supports you.',
    );
  });

  it('suggests the answers to the change that the agent already knows', async () => {
    const newPrice = answered({
      meaning: 'Price counts less now.',
      sentence: 'You pay {price} for everything.',
      usesOtherWay: false,
      limitFacts: [],
    });
    model.willReply(
      writtenAnswers('Dear buyer.'),
      nothingUnproven,
      newPrice,
      answered({ unproven: [] }),
    );
    const change = { noticeId: changeNoticeId };
    await start();
    await approveAll(await finish());
    await visitor.sendJson('POST', `bids/${visitor.bidId}/notice`, change);
    expect((await visitor.askAgent('price')).status).toBe(202);
    await waitFor(async () => {
      expect(findPromise(await visitor.readBid(), 'price').draft).not.toBeNull();
    });

    visitor = await TestVisitor.start(testApp.url);
    await changeFact('yearly-sales', yearlySales);
    await start();
    await approveAll(await finish());
    await visitor.sendJson('POST', `bids/${visitor.bidId}/notice`, change);

    const bid = await visitor.readBid();
    expect(model.questions).toHaveLength(4);
    expect(findPromise(bid, 'price').draft).toMatchObject({
      sentence: 'You pay {price} for everything.',
      isSavedAnswer: true,
    });
    expect(findPromise(bid, 'finance').draft).toBeNull();
  });

  it('keeps every step in the activity', async () => {
    model.willReply(writtenAnswers('Welcome.'), nothingUnproven);
    await start();
    await approveAll(await finish());

    const entries = await visitor.readActivity();
    const count = (kind: ActivityEntry['kind']) =>
      entries.filter((entry) => entry.kind === kind).length;

    expect(count('approval')).toBe(demoPromises.length);
    expect(entries).toContainEqual(
      expect.objectContaining({ kind: 'firstDraft', isWritten: true }),
    );
  });

  it('writes only once when a person clicks two times', async () => {
    const reply = Promise.withResolvers<Reply>();
    model.willReply(reply.promise, nothingUnproven);

    await start();
    const { firstDraft: writing, round } = await visitor.readBid();
    expect(writing?.state).toBe('writing');
    await start();
    reply.resolve(writtenAnswers('Hi.'));

    const bid = await finish();
    expect(bid.round).toBe(round);
    expect(bid.firstDraft?.state).toBe('done');
    expect(model.questions).toHaveLength(2);
  });

  it('lets a person write an answer when the agent cannot, and keeps it for the next try', async () => {
    await start();
    const failed = await finish();
    expect(failed.firstDraft).toEqual({ state: 'failed', failure: 'noAnswer' });
    expect(failed.promises.every(({ wording }) => wording.sentence === '')).toBe(true);

    const team = findPromise(failed, 'team');
    const { sourceVersions } = team.wording;
    const own = {
      sentence: '{team-size} people help you.',
      sourceVersions: { ...sourceVersions, 'team-size': 1 },
    };
    expect((await visitor.approve(failed, team, own)).status).toBe(204);
    expect(
      (await visitor.approve(failed, findPromise(failed, 'start'), { sentence: ' ' })).status,
    ).toBe(400);

    model.willReply(
      answered({
        answers: demoPromises
          .filter(({ id }) => id !== 'team')
          .map(({ id, sentence }) => ({ questionId: id, meaning: '', sentence })),
      }),
      nothingUnproven,
    );
    await start();
    const bid = await finish();

    expect(bid.round).toBe(failed.round);
    expect(findPromise(bid, 'team')).toMatchObject({
      status: { kind: 'safe' },
      draft: null,
      wording: { sentence: '{team-size} people help you.' },
    });
    expect(findPromise(bid, 'price').draft?.sentence).toBe('Our price is {price}.');
  });

  it('keeps the answers when a person asks for a first draft again too early', async () => {
    model.willReply(writtenAnswers('Good morning.'), nothingUnproven);
    await start();
    const draft = await finish();
    expect((await visitor.approve(draft, findPromise(draft, 'team'))).status).toBe(204);
    const before = await visitor.readBid();

    await start();

    expect(await visitor.readBid()).toEqual(before);
    expect(model.questions).toHaveLength(2);
  });

  it('starts from the beginning after a person approved every answer', async () => {
    model.willReply(writtenAnswers('Good evening.'), nothingUnproven);
    await start();
    const approved = await approveAll(await finish());

    await start();
    const bid = await finish();

    expect(bid.round).toBe(approved.round + 1);
    expect(bid.promises.every(({ approvalVersion }) => approvalVersion === 0)).toBe(true);
  });

  it('forgets an old error under one answer after the next try works', async () => {
    await start();
    await finish();
    expect((await visitor.askAgent('team')).status).toBe(202);
    await waitFor(async () => {
      expect(findPromise(await visitor.readBid(), 'team').job?.state).toBe('failed');
    });

    model.willReply(writtenAnswers('Hi there.'), nothingUnproven);
    await start();

    expect(findPromise(await finish(), 'team').job).toBeNull();
  });

  it('stops the work on one answer when the whole first draft starts again', async () => {
    const reply = Promise.withResolvers<Reply>();
    await start();
    await finish();
    model.willReply(reply.promise, writtenAnswers('Hello all.'), nothingUnproven);
    const oldJob = jobSchema.parse(await (await visitor.askAgent('team')).json());
    await waitFor(() => {
      expect(model.questions).toHaveLength(1);
    });

    await start();
    const bid = await finish();
    expect(await visitor.readJob(oldJob.id)).toMatchObject({ state: 'failed', failure: 'tooLate' });
    reply.resolve({ kind: 'busy' });

    expect(findPromise(bid, 'team')).toMatchObject({
      job: null,
      draft: { sentence: 'Hello all. Our team of {team-size} supports you.' },
    });
  });

  it('asks for one answer with the question of the buyer', async () => {
    model.willReply(writtenAnswers('Hello you.'), nothingUnproven);
    await start();
    await finish();

    await visitor.askAgent('team');

    await waitFor(() => {
      expect(model.questions.length).toBeGreaterThan(2);
    });
    expect(JSON.parse(model.questions[2]?.input ?? '')).toMatchObject({
      promise: 'Who will support us?',
      approvedSentence: '',
      rejectedSentence: 'Hello you. Our team of {team-size} supports you.',
    });
  });

  it('never saves answers that come after a fact changed', async () => {
    const reply = Promise.withResolvers<Reply>();
    model.willReply(reply.promise, nothingUnproven);
    await start();
    await waitFor(() => {
      expect(model.questions).toHaveLength(1);
    });

    expect((await changeFact('price', 22_000_000)).status).toBe(200);
    reply.resolve(writtenAnswers('Late.'));

    const bid = await finish();
    expect(bid.firstDraft).toEqual({ state: 'failed', failure: 'tooLate' });
    expect(bid.promises.every(({ draft }) => draft === null)).toBe(true);
  });

  it('uses the company facts that a person changed', async () => {
    await changeFact('cyber-insurance', 50_000_000);
    model.willReply(writtenAnswers('Hey.'), nothingUnproven);

    await start();

    const { status } = findPromise(await finish(), 'insurance');
    expect(status.kind).toBe('broken');
  });

  it('forgets a first draft when a person replays the change', async () => {
    const reply = Promise.withResolvers<Reply>();
    model.willReply(reply.promise, nothingUnproven);
    await start();

    await visitor.replay();
    reply.resolve(writtenAnswers('Old.'));

    await waitFor(() => {
      expect(model.questions).toHaveLength(2);
    });
    const bid = await visitor.readBid();
    expect(bid.firstDraft).toBeNull();
    expect(bid.readiness.openPromises).toEqual(['price', 'functions', 'finance']);
  });

  it('can start again after the server stopped in the middle', async () => {
    const reply = Promise.withResolvers<Reply>();
    model.willReply(reply.promise, writtenAnswers('Again.'), nothingUnproven);
    await start();
    await waitFor(() => {
      expect(model.questions).toHaveLength(1);
    });
    await testApp.app
      .get(Database)
      .asVisitor(visitor.id, (tx) =>
        tx.update(firstDraft).set({ touchedAt: sql`now() - interval '3 minutes'` }),
      );
    expect((await visitor.readBid()).firstDraft).toEqual({ state: 'failed', failure: 'noAnswer' });

    await start();
    const bid = await finish();
    expect(findPromise(bid, 'price').draft?.sentence).toBe('Again. Our price is {price}.');
    reply.resolve({ kind: 'busy' });
  });

  it('does not touch the bid of another visitor', async () => {
    const other = await TestVisitor.start(testApp.url);

    const response = await other.request(`bids/${visitor.bidId}/first-draft`, { method: 'POST' });

    expect(response.status).toBe(404);
    expect((await visitor.readBid()).round).toBe(1);
  });
});
