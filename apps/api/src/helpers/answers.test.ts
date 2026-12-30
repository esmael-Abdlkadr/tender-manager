import {
  answerReadingSchema,
  askedQuestionSchema,
  type Bid,
  type HelperAnswer,
  type PlanMove,
} from '@tender/contract';
import { instant, type Value } from '@tender/engine';
import { afterEach, beforeEach, describe, expect, inject, it } from 'vitest';
import { FakeMailer } from '../testing/fake-mailer.js';
import { answered, FakeModel } from '../testing/fake-model.js';
import { startTestApp, type TestApp } from '../testing/test-app.js';
import { createTestDatabase, runIn, type TestDatabase } from '../testing/test-database.js';
import { TestVisitor } from '../testing/test-visitor.js';

const may = instant('2027-05-01T00:00:00Z');
const middle = instant('2027-04-15T00:00:00.000Z');
const buyerWords = '1 May is too late for us. We can start on 15 April.';

describe('answers in own words', () => {
  const mailer = new FakeMailer();
  const model = new FakeModel();
  let database: TestDatabase;
  let testApp: TestApp;
  let visitor: TestVisitor;

  beforeEach(async () => {
    database = await createTestDatabase(inject('databases').template);
    testApp = await startTestApp({ databaseUrl: database.app, mailer, quickModels: [model] });
    mailer.willAnswer();
    model.willReply();
    visitor = await TestVisitor.start(testApp.url);
    await visitor.work();
    await visitor.changeFact('team-free-from', may);
  });

  afterEach(async () => {
    await testApp.app.close();
    await database.drop();
  });

  async function ask(helper: 'team' | 'buyer'): Promise<string> {
    const { id, rescue } = await visitor.readBid();
    const isForHelper = (move: PlanMove) => move.kind === 'change' && move.by === helper;
    const plan = rescue?.plans.find(({ moves }) => moves.every(isForHelper));
    await visitor.sendJson('POST', `bids/${id}/rescue`, { planId: plan?.id });
    return findOpenQuestion(await visitor.readBid());
  }

  function answer(questionId: string, change: Partial<HelperAnswer>): Promise<Response> {
    return visitor.sendJson('POST', `answers/${questionId}`, {
      isAgreed: false,
      offer: null,
      words: null,
      ...change,
    });
  }

  function read(questionId: string, words: string): Promise<Response> {
    return visitor.sendJson('POST', `answers/${questionId}/reading`, { words });
  }

  const valueOf = ({ facts, rules }: Bid, sourceId: string) =>
    [...rules, ...facts].find(({ id }) => id === sourceId)?.value;

  const listSteps = async () => (await visitor.readMorning()).shift?.steps ?? [];

  it('reads the words, and changes nothing before the person says that it is right', async () => {
    const questionId = await ask('buyer');
    model.willReply(answered({ kind: 'offer', value: '2027-04-15' }));

    const reading = answerReadingSchema.parse(await (await read(questionId, buyerWords)).json());
    expect(reading).toEqual({ kind: 'offer', value: middle });
    expect(JSON.parse(model.questions[0]?.input ?? '')).toEqual({
      question: { title: 'Contract start', now: '1 April 2027', wanted: '1 May 2027' },
      answer: buyerWords,
    });
    expect(findOpenQuestion(await visitor.readBid())).toBe(questionId);
  });

  it.each([
    ['a clear yes', { kind: 'yes', value: null }, { kind: 'yes' }],
    ['a clear no', { kind: 'no', value: null }, { kind: 'no' }],
    ['words that are not exact', { kind: 'unclear', value: null }, { kind: 'unclear' }],
  ])('understands %s', async (_, reply, expected) => {
    const questionId = await ask('buyer');
    model.willReply(answered(reply));
    expect(await (await read(questionId, 'The words of the buyer')).json()).toEqual(expected);
  });

  it('takes the same day as in the question for a yes', async () => {
    const questionId = await ask('buyer');
    model.willReply(answered({ kind: 'offer', value: '1 May 2027' }));
    const response = await read(questionId, 'The 1st of May is what we can do.');
    expect(await response.json()).toEqual({ kind: 'yes' });
  });

  it.each([
    ['is not a real date', '31 April 2027', 'We can do 31 April.'],
    ['is calculated by the AI', '2027-04-17', 'Can you do two weeks earlier?'],
  ])('does not take a day that %s', async (_, value, words) => {
    const questionId = await ask('buyer');
    model.willReply(answered({ kind: 'offer', value }));
    expect((await read(questionId, words)).status).toBe(503);
  });

  it('finds the middle between the buyer and the team without a new order', async () => {
    const buyerQuestion = await ask('buyer');
    mailer.willAnswer();
    expect((await answer(buyerQuestion, { offer: middle, words: buyerWords })).status).toBe(204);

    const waiting = await visitor.readBid();
    expect(valueOf(waiting, 'contract-start')).toEqual(middle);
    expect(waiting.questions).toMatchObject([
      { helper: 'buyer', isAgreed: false, offer: middle, answer: buyerWords },
      { helper: 'team', isAgreed: null, value: middle },
    ]);
    await expect.poll(() => mailer.emails).toHaveLength(1);
    expect(mailer.emails[0]?.body).toContain(`The buyer wrote: “${buyerWords}”`);

    const { decisions } = await visitor.readMorning();
    expect(decisions[0]).toMatchObject({
      kind: 'answer',
      question: { helper: 'team' },
      lastAnswer: { answer: buyerWords },
    });

    await answer(findOpenQuestion(waiting), { isAgreed: true });
    const saved = await visitor.readBid();
    expect(saved.rescue).toBeNull();
    expect(valueOf(saved, 'team-free-from')).toEqual(middle);
    expect((await listSteps()).slice(-4).map(({ words }) => words)).toEqual([
      'The buyer answered: Finance system',
      'I asked our team by myself: Finance system',
      'Our team answered: Finance system',
      'No promise is broken anymore: Finance system',
    ]);
  });

  it('keeps the offer of the buyer as the limit when our own date changed in between', async () => {
    const questionId = await ask('buyer');
    await visitor.changeFact('team-free-from', instant('2027-04-20T00:00:00Z'));
    await answer(questionId, { offer: middle, words: buyerWords });

    const { questions, rescue } = await visitor.readBid();
    expect(questions).toMatchObject([
      { helper: 'buyer', isAgreed: false, offer: middle },
      { helper: 'team', isAgreed: null, value: middle },
    ]);
    expect(rescue?.plans).toMatchObject([{ moves: [{ by: 'team', after: middle }] }]);
  });

  it('tells the news as the answer to the order that started it', async () => {
    model.willReply(answered({ move: { tool: 'answer', words: 'I ask the buyer.', actions: [] } }));
    const { shift } = await visitor.order('Save the finance bid.');
    expect(shift?.answer).toBe('I ask the buyer.');

    const questionId = await ask('buyer');
    await answer(questionId, { offer: middle, words: buyerWords });
    const news = async () => (await visitor.readMorning()).shift?.answer;
    expect(await news()).toBe(
      `The buyer wrote: “${buyerWords}” So I asked our team if 15 April 2027 is possible for them.`,
    );

    await answer(findOpenQuestion(await visitor.readBid()), { isAgreed: true });
    expect(await news()).toBe(
      'Our team said yes to “Team is free from: 15 April 2027”. No promise is broken anymore in “Finance system”.',
    );
  });

  it('never writes to the buyer without a yes', async () => {
    const teamQuestion = await ask('team');
    await expect.poll(() => mailer.emails.at(-1)?.subject).toContain('Can we do this?');
    mailer.willAnswer();
    await answer(teamQuestion, { offer: middle, words: 'We can start on 15 April.' });

    const { questions } = await visitor.readBid();
    expect(questions).toHaveLength(1);
    const { decisions } = await visitor.readMorning();
    expect(decisions[0]).toMatchObject({
      kind: 'rescue',
      lastAnswer: { helper: 'team', offer: middle },
      plans: [{ moves: [{ by: 'buyer', sourceId: 'contract-start', after: middle }] }],
    });
    expect(mailer.emails).toEqual([]);
    expect((await listSteps()).at(-1)?.detail).toContain('I need your yes for it.');
  });

  it('refuses an offer that is not possible', async () => {
    const questionId = await ask('buyer');
    const wrongKind: Value = { kind: 'number', amount: 15 };
    expect((await answer(questionId, { offer: wrongKind })).status).toBe(422);
    expect((await answer(questionId, { isAgreed: true, offer: middle })).status).toBe(400);
    expect(findOpenQuestion(await visitor.readBid())).toBe(questionId);
  });

  it('asks the team again when nobody answers, but not every night', async () => {
    const questionId = await ask('team');
    await runIn(database.owner, "update helper_question set asked_at = now() - interval '2 days'");
    mailer.willAnswer();

    await visitor.work();
    expect(await listSteps()).toContainEqual(
      expect.objectContaining({ words: 'I asked our team again: Team is free from' }),
    );
    const isReminder = ({ subject }: { subject: string }) =>
      subject.startsWith('I still need your answer.');
    await expect.poll(() => mailer.emails.filter(isReminder)).toHaveLength(1);

    await visitor.work();
    expect(mailer.emails.filter(isReminder)).toHaveLength(1);
    expect(findOpenQuestion(await visitor.readBid())).toBe(questionId);
  });

  it('stops waiting when the last day is near, and looks for another way', async () => {
    const questionId = await ask('team');
    await runIn(database.owner, "update helper_question set asked_at = now() - interval '2 days'");
    await runIn(database.owner, "update notice set closes_at = now() + interval '2 days'");

    const { decisions, shift } = await visitor.work();
    expect(shift?.steps.map(({ words }) => words)).toEqual(
      expect.arrayContaining([
        'Our team did not answer: Finance system',
        'I found the next way: Finance system',
      ]),
    );
    expect(decisions).toContainEqual(
      expect.objectContaining({
        kind: 'rescue',
        lastAnswer: expect.objectContaining({ hasNoAnswer: true }) as unknown,
      }),
    );

    const page = await visitor.request(`answers/${questionId}`);
    expect(askedQuestionSchema.parse(await page.json())).toMatchObject({
      isOpen: false,
      isAgreed: null,
    });
    expect((await answer(questionId, { isAgreed: true })).status).toBe(409);
  });
});

function findOpenQuestion({ questions }: Bid): string {
  return questions.find(({ isAgreed }) => isAgreed === null)?.id ?? '';
}
