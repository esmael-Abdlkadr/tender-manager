import { askedQuestionSchema, type Bid, type HelperAnswer, type PlanMove } from '@tender/contract';
import { instant, money } from '@tender/engine';
import { afterAll, beforeAll, beforeEach, describe, expect, inject, it } from 'vitest';
import { FakeMailer } from '../testing/fake-mailer.js';
import { startTestApp, type TestApp } from '../testing/test-app.js';
import { createTestDatabase, type TestDatabase } from '../testing/test-database.js';
import { TestVisitor } from '../testing/test-visitor.js';

const may = instant('2027-05-01T00:00:00Z');

describe('ways to save a broken bid', () => {
  const mailer = new FakeMailer();
  let database: TestDatabase;
  let testApp: TestApp;
  let visitor: TestVisitor;

  beforeAll(async () => {
    database = await createTestDatabase(inject('databases').template);
    testApp = await startTestApp({ databaseUrl: database.app, mailer });
  });

  beforeEach(async () => {
    mailer.willAnswer();
    visitor = await TestVisitor.start(testApp.url);
  });

  afterAll(async () => {
    await testApp.app.close();
    await database.drop();
  });

  const listMoves = ({ rescue }: Bid): PlanMove[][] =>
    rescue?.plans.map(({ moves }) => moves) ?? [];

  const statusOf = ({ promises }: Bid, promiseId: string) =>
    promises.find(({ id }) => id === promiseId)?.status.kind;

  async function usePlan(bid: Bid, matches: (moves: readonly PlanMove[]) => boolean) {
    const plan = bid.rescue?.plans.find(({ moves }) => matches(moves));
    return visitor.sendJson('POST', `bids/${bid.id}/rescue`, { planId: plan?.id ?? 'no plan' });
  }

  function answer(bid: Bid, isAgreed: boolean): Promise<Response> {
    const question = bid.questions.find((item) => item.isAgreed === null) ?? bid.questions[0];
    return visitor.sendJson('POST', `answers/${question?.id}`, say(isAgreed));
  }

  it('has no plan when nothing is broken', async () => {
    expect((await visitor.readBid()).rescue).toBeNull();
  });

  it('lowers the price to the highest price that works', async () => {
    await visitor.changeFact('yearly-sales', money(1_100_000));
    const broken = await visitor.readBid();
    expect(statusOf(broken, 'price')).toBe('broken');
    expect(listMoves(broken)).toMatchObject([
      [{ kind: 'change', by: 'us', sourceId: 'price', after: money(220_000) }],
    ]);

    expect((await usePlan(broken, () => true)).status).toBe(204);
    const saved = await visitor.readBid();
    expect(saved.rescue).toBeNull();
    expect(saved.facts.find(({ id }) => id === 'price')?.value).toEqual(money(220_000));
    expect((await usePlan(broken, () => true)).status).toBe(409);
  });

  it('asks the team by email, and a question is not a proof', async () => {
    await visitor.changeFact('team-free-from', may);
    const broken = await visitor.readBid();
    const asksTeam = (moves: readonly PlanMove[]) =>
      moves.every((move) => move.kind === 'change' && move.by === 'team');
    expect((await usePlan(broken, asksTeam)).status).toBe(204);

    await expect.poll(() => mailer.emails.at(-1)?.subject).toContain('Can we do this?');
    const waiting = await visitor.readBid();
    expect(statusOf(waiting, 'start')).toBe('broken');
    expect((await usePlan(waiting, () => true)).status).toBe(409);

    expect((await answer(waiting, true)).status).toBe(204);
    const saved = await visitor.readBid();
    expect(saved.rescue).toBeNull();
    expect(statusOf(saved, 'start')).toBe('safe');
    expect((await answer(waiting, true)).status).toBe(409);
  });

  it('looks for another way when the team says no', async () => {
    await visitor.changeFact('team-free-from', may);
    const before = await visitor.readBid();
    const isTeam = (move: PlanMove) => move.kind === 'change' && move.by === 'team';
    await usePlan(before, (moves) => moves.every(isTeam));
    await answer(await visitor.readBid(), false);

    const after = await visitor.readBid();
    expect(after.questions).toMatchObject([{ isAgreed: false }]);
    expect(listMoves(after).flat().some(isTeam)).toBe(false);
  });

  it('continues by itself when the team clicks yes in the email', async () => {
    await visitor.changeFact('team-free-from', may);
    await usePlan(
      await visitor.readBid(),
      ([move]) => move?.kind === 'change' && move.by === 'team',
    );
    const [question] = (await visitor.readBid()).questions;
    const path = `answers/${question?.id}`;
    await expect
      .poll(() =>
        mailer.emails.some(({ body }) =>
          body.includes(`https://tender.test/answer/${question?.id}`),
        ),
      )
      .toBe(true);

    const colleague = await TestVisitor.start(testApp.url);
    const asked = askedQuestionSchema.parse(await (await colleague.request(path)).json());
    expect(asked).toMatchObject({ helper: 'team', title: 'Team is free from', isOpen: true });

    expect((await colleague.sendJson('POST', path, say(true))).status).toBe(204);
    expect(statusOf(await visitor.readBid(), 'start')).toBe('safe');

    expect((await colleague.sendJson('POST', path, say(false))).status).toBe(409);
    const unknown = await colleague.request('answers/11111111-1111-4111-8111-111111111111');
    expect(unknown.status).toBe(404);
  });

  it('stops a bid, and a stopped bid gets no alert', async () => {
    const response = await visitor.request(`bids/${visitor.bidId}/stop`, { method: 'POST' });
    expect(response.status).toBe(204);
    await visitor.changeFact('team-free-from', may);

    expect((await visitor.readBid()).isStopped).toBe(true);
    expect((await visitor.readMorning()).decisions).toEqual([]);
    expect(mailer.emails).toEqual([]);
  });

  it('never touches the bid of another person', async () => {
    const other = await TestVisitor.start(testApp.url);
    const paths = ['rescue', 'stop', 'approvals', 'later-start'].map(
      (path) => `bids/${other.bidId}/${path}`,
    );
    const bodies = [{ planId: 'x' }, {}, [approval], { startsAt: '2027-05-01T00:00:00Z' }];
    const answers = await Promise.all(
      paths.map((path, index) => visitor.sendJson('POST', path, bodies[index])),
    );
    expect(answers.map(({ status }) => status)).toEqual([404, 404, 404, 404]);
  });
});

const say = (isAgreed: boolean): HelperAnswer => ({ isAgreed, offer: null, words: null });

const approval = {
  promiseId: 'price',
  round: 1,
  approvalVersion: 1,
  draftAnsweredAt: null,
  sentence: 'Our price is {price}.',
  sourceVersions: { price: 1 },
};
