import type { Morning, MorningDecision } from '@tender/contract';
import { instant, money, number } from '@tender/engine';
import { afterEach, beforeEach, describe, expect, inject, it } from 'vitest';
import type { Reply } from '../ai/language-model.js';
import { FakeContractsFinder, pastContract } from '../testing/fake-contracts-finder.js';
import { FakeFindTender } from '../testing/fake-find-tender.js';
import { FakeMailer } from '../testing/fake-mailer.js';
import { answered, FakeModel } from '../testing/fake-model.js';
import { gisTenderId, readGisRelease } from '../testing/gis-tender.js';
import { startTestApp, type TestApp } from '../testing/test-app.js';
import { createTestDatabase, type TestDatabase } from '../testing/test-database.js';
import { TestVisitor } from '../testing/test-visitor.js';

const inDays = (days: number) => new Date(Date.now() + days * 24 * 3_600_000).toISOString();

const move = (tool: string, input: object) => answered({ move: { tool, ...input } });
const action = (kind: string, target: string, value = '') => ({ kind, target, value });
const plan = (words: string, ...actions: object[]) => move('answer', { words, actions });
const search = (...words: string[]) =>
  move('searchTenders', { words, maximumPounds: null, startsAfter: null });
const choice = (isOurWork: boolean, reason: string) =>
  answered({ choices: [{ tenderId: gisTenderId, isOurWork, reason, kind: 'maps' }] });

const june = '2027-06-01';
const tryJune = move('tryFacts', { facts: [{ factId: 'team-free-from', value: june }] });
const changeToJune = action('changeFact', 'team-free-from', june);
const juneOrder = 'Our team is busy until June. What now?';

describe('an order', () => {
  let contractsFinder: FakeContractsFinder;
  let database: TestDatabase;
  let findTender: FakeFindTender;
  let mailer: FakeMailer;
  let model: FakeModel;
  let testApp: TestApp;
  let visitor: TestVisitor;

  beforeEach(async () => {
    database = await createTestDatabase(inject('databases').template);
    contractsFinder = new FakeContractsFinder();
    findTender = new FakeFindTender();
    mailer = new FakeMailer();
    model = new FakeModel();
    testApp = await startTestApp({
      contractsFinder,
      databaseUrl: database.app,
      findTender,
      mailer,
      quickModels: [model, model],
    });
    visitor = await TestVisitor.start(testApp.url);
  });

  afterEach(async () => {
    await testApp.app.close();
    await database.drop();
  });

  it('is tried on a copy, planned, and done after one yes', async () => {
    model.willReply(
      tryJune,
      plan(
        'The bid breaks. We ask for a later start.',
        changeToJune,
        action('saveBid', 'bid-1-way-1'),
      ),
    );
    const planned = await visitor.order(juneOrder);
    expect(planned.shift).toMatchObject({ order: juneOrder, state: 'done' });
    expect(describeSteps(planned)).toEqual([
      ['guard', 'What if “Team is free from” is 1 June 2027?'],
      ['planner', 'My plan is ready: 2 steps'],
    ]);
    expect(findPlan(planned)).toMatchObject({
      order: juneOrder,
      actions: [
        {
          kind: 'changeFact',
          factId: 'team-free-from',
          after: { time: '2027-06-01T00:00:00.000Z' },
        },
        { kind: 'saveBid', tender: 'Finance system' },
      ],
    });
    const before = await visitor.readBid();
    expect(before.promises.some(({ status }) => status.kind === 'broken')).toBe(false);
    expect(before.questions).toEqual([]);

    const done = await visitor.answerPlan(planned, true);
    expect(done.shift?.answer).toBe('Done. I did both and checked the bids again.');
    expect(findPlan(done)).toBeUndefined();
    expect(done.decisions.map(({ kind }) => kind)).toContain('answer');
    const after = await visitor.readBid();
    expect(after.questions).toMatchObject([{ helper: 'buyer', isAgreed: null }]);
    expect(after.facts.find(({ id }) => id === 'team-free-from')).toMatchObject({ version: 2 });
    expect(mailer.emails.map(({ subject }) => subject)).toEqual([
      'Question about Finance system, notice 118818-2026',
    ]);
  });

  it('changes nothing after a no, and a plan is answered only once', async () => {
    model.willReply(tryJune, plan('We change the date.', changeToJune));
    const planned = await visitor.order(juneOrder);
    const path = `morning/plans/${findPlan(planned)?.shiftId}`;

    expect((await visitor.sendJson('POST', path, { isAccepted: false })).status).toBe(202);
    expect((await visitor.sendJson('POST', path, { isAccepted: true })).status).toBe(409);
    const morning = await visitor.readMorning();
    expect(findPlan(morning)).toBeUndefined();
    expect(morning.shift?.answer).toBe('We change the date. You said no, so I changed nothing.');
    const { facts } = await visitor.readBid();
    expect(facts.find(({ id }) => id === 'team-free-from')).toMatchObject({ version: 1 });
  });

  it('does not use a plan of another person', async () => {
    model.willReply(tryJune, plan('We change the date.', changeToJune));
    const planned = await visitor.order(juneOrder);
    const stranger = await TestVisitor.start(testApp.url);
    const path = `morning/plans/${findPlan(planned)?.shiftId}`;
    expect((await stranger.sendJson('POST', path, { isAccepted: true })).status).toBe(409);
  });

  it('says it when something changed after the plan', async () => {
    model.willReply(tryJune, plan('We change the date.', changeToJune));
    const planned = await visitor.order(juneOrder);
    await visitor.changeFact('team-free-from', instant('2027-03-15T00:00:00Z'));

    const done = await visitor.answerPlan(planned, true);
    expect(done.shift?.answer).toMatch(/^I did 0 of 1 step\./);
    const { facts } = await visitor.readBid();
    expect(facts.find(({ id }) => id === 'team-free-from')?.value).toEqual(
      instant('2027-03-15T00:00:00Z'),
    );
  });

  it.each([
    {
      name: 'a change that it did not try',
      moves: [plan('We change the date.', changeToJune)],
      problems: ['Use tryFacts for "team-free-from" before you plan to change it.'],
    },
    {
      name: 'a stop of a bid that it can save',
      moves: [tryJune, plan('We stop it.', changeToJune, action('stopBid', 'bid-1'))],
      problems: ['"bid-1" has a way to save it. Use saveBid with "bid-1-way-1", do not stop it.'],
    },
    {
      name: 'a way that does not exist',
      moves: [tryJune, plan('We save it.', changeToJune, action('saveBid', 'bid-1-way-9'))],
      problems: [
        'There is no way "bid-1-way-9" with the facts in your actions. If you tried a change, put it in the actions too.',
      ],
    },
    {
      name: 'a tender that it did not find',
      moves: [plan('We start it.', action('startBid', 'tender-7'))],
      problems: ['There is no tender "tender-7".'],
    },
    {
      name: 'a price that breaks the bid',
      moves: [plan('We change the price.', action('changePrice', 'bid-1', '900000'))],
      problems: [expect.stringContaining('This price breaks the bid') as string],
    },
    {
      name: 'words that are not true',
      moves: [tryJune, plan('We have stopped bid-1 for 999 GBP.', changeToJune)],
      problems: [
        'The number 999 in "words" is not in the input.',
        'Do not write names like "bid-1" in "words".',
        'Nothing is done before the yes. Write "we will" and not "we have" in "words".',
      ],
    },
  ])('never plans $name', async ({ moves, problems }) => {
    model.willReply(...moves, plan('We found nothing.'));
    const { decisions, shift } = await visitor.order(juneOrder);
    expect(readProblems(model.questions.at(-1)?.input)).toEqual(problems);
    expect(shift?.answer).toBe('We found nothing.');
    expect(decisions.some(({ kind }) => kind === 'plan')).toBe(false);
  });

  it('never sends private facts to the AI', async () => {
    model.willReply(plan('We do not know it.'));
    const morning = await visitor.order('What is our lowest price?');
    expect(morning.shift?.answer).toBe('We do not know it.');
    expect(findPlan(morning)).toBeUndefined();
    const [question] = model.questions;
    expect(question?.input).not.toMatch(/210,?000|lowest-price/);
  });

  it('does not say which price is too low', async () => {
    model.willReply(
      plan('We change the price.', action('changePrice', 'bid-1', '100000')),
      plan('We change the price.', action('changePrice', 'bid-1', '£220,000')),
    );
    const planned = await visitor.order('Make the price 100000, or 220000 if you must');
    expect(readProblems(model.questions[1]?.input)).toEqual([
      'This price breaks the bid: A private limit of the company does not allow it.',
    ]);
    await visitor.answerPlan(planned, true);
    const { facts, promises } = await visitor.readBid();
    expect(facts.find(({ id }) => id === 'price')?.value).toEqual(money(220_000));
    expect(promises.some(({ status }) => status.kind === 'broken')).toBe(false);
  });

  it('stops a bid when the person asks for it', async () => {
    model.willReply(plan('We will stop it.', action('stopBid', 'bid-1')));
    const planned = await visitor.order('Stop the finance bid');
    const { bids } = await visitor.answerPlan(planned, true);
    expect(bids).toMatchObject([{ title: 'Finance system', isStopped: true }]);
  });

  it('answers a question about past winners with public data', async () => {
    contractsFinder.willFind(
      [40, 50, 60, 70, 80].map((price) => pastContract('GIS system', 'Esri', price * 1000)),
    );
    model.willReply(
      move('findWinners', { words: 'GIS', since: null, until: '2099-12-31' }),
      move('findWinners', { words: 'GIS', since: null, until: null }),
      plan('Esri won most. The middle price was 60,000 GBP.'),
    );
    const { decisions, shift } = await visitor.order('Who wins GIS jobs?');
    expect(shift?.answer).toBe('Esri won most. The middle price was 60,000 GBP.');
    expect(shift?.steps[0]?.agent).toBe('researcher');
    expect(shift?.steps[0]?.detail).toContain('5 similar contracts in the last 6 years.');
    expect(model.questions[1]?.input).toContain('must not be in the future');
    expect(decisions.some(({ kind }) => kind === 'plan')).toBe(false);
  });

  it('remembers the last orders', async () => {
    model.willReply(plan('We have one bid.'), plan('It is the finance system.'));
    await visitor.order('How many bids do we have?');
    await visitor.order('Which one?');
    expect(JSON.parse(model.questions[1]?.input ?? '{}')).toMatchObject({
      earlier: [{ order: 'How many bids do we have?', answer: 'We have one bid.' }],
    });
  });

  it('stops when the AI does not answer', async () => {
    model.willReply();
    const { decisions, shift } = await visitor.order(juneOrder);
    expect(shift).toMatchObject({ answer: null, state: 'stopped' });
    expect(shift?.steps.at(-1)?.words).toBe('I could not finish the plan');
    expect(decisions.map(({ kind }) => kind)).toEqual(['approve']);
  });

  it('takes one order at a time', async () => {
    const reply = Promise.withResolvers<Reply>();
    model.willReply(reply.promise);
    const words = { words: juneOrder };
    expect((await visitor.sendJson('POST', 'morning/order', words)).status).toBe(202);
    expect((await visitor.sendJson('POST', 'morning/order', words)).status).toBe(409);
    reply.resolve(plan('Nothing breaks.'));
    await expect.poll(async () => (await visitor.readMorning()).shift?.state).toBe('done');
  });

  it('refuses an empty or a very long order', async () => {
    for (const words of ['  a ', 'a'.repeat(501), 'broken \0 text']) {
      const { status } = await visitor.sendJson('POST', 'morning/order', { words });
      expect(status).toBe(400);
    }
  });

  describe('with a new tender', () => {
    beforeEach(async () => {
      const release = await readGisRelease(inDays(30));
      findTender.publishReleases(release);
      findTender.publishRecord(gisTenderId, release);
      await testApp.runTimer();
    });

    it('finds it, starts the bid, and checks it', async () => {
      model.willReply(
        search('map', 'gis'),
        choice(true, 'It is a map system.'),
        plan('We found one for Oxford City Council.', action('startBid', 'tender-1')),
      );
      const planned = await visitor.order('Find us a map job');
      expect(planned.shift?.steps[0]).toMatchObject({
        words: 'I searched 1 open tender',
        detail: '1 can fit:\nCorporate Geographic Information System (GIS)',
      });

      const done = await visitor.answerPlan(planned, true);
      expect(done.bids).toHaveLength(2);
      expect(describeSteps(done).at(0)).toEqual([
        'finder',
        'Done: Start a bid: Corporate Geographic Information System (GIS)',
      ]);
    });

    it('does not offer a tender that is not our work', async () => {
      model.willReply(
        search('gis'),
        choice(false, 'We do not make maps.'),
        plan('We found one.', action('startBid', 'tender-1')),
        plan('We found no job that fits us.'),
      );
      const morning = await visitor.order('Find us a map job');
      const { shift } = morning;
      expect(shift?.steps[0]?.detail).toBe(
        'I said no to 1:\nCorporate Geographic Information System (GIS): We do not make maps.',
      );
      expect(shift?.answer).toBe('We found no job that fits us.');
      expect(findPlan(morning)).toBeUndefined();
      expect(model.questions.at(-1)?.input).toContain('No search showed \\"tender-1\\"');
    });

    it('says it when we already have a bid for such a tender', async () => {
      model.willReply(
        search('gis'),
        choice(true, 'It is a map system.'),
        plan('We found one.', action('startBid', 'tender-1')),
      );
      await visitor.answerPlan(await visitor.order('Find us a map job'), true);

      model.willReply(search('gis'), plan('We already have a bid for Oxford City Council.'));
      const { shift } = await visitor.order('Find us a map job');
      expect(shift?.steps[0]).toMatchObject({
        words: 'I searched 1 open tender',
        detail: 'We already have a bid:\nCorporate Geographic Information System (GIS)',
      });
    });

    it('follows a rule every night after the person gave it once', async () => {
      const rule = 'We do not work for councils.';
      model.willReply(
        plan(
          'We will follow it.',
          action('remember', '', rule),
          action('changeBudget', '', '300000'),
        ),
      );
      const planned = await visitor.order('Never take jobs from councils, and only up to 300000');
      const done = await visitor.answerPlan(planned, true);
      expect(done.shift?.answer).toBe('Done. I did both.');
      const { goal } = await visitor.readScout();
      expect(goal.about.endsWith(rule)).toBe(true);
      expect(goal.maximumPounds).toBe(300_000);

      model.willReply(choice(false, 'It is a council.'));
      await visitor.work();
      expect(model.questions[0]?.input).toContain(rule);
    });
  });

  it('changes a fact that breaks nothing', async () => {
    model.willReply(
      move('tryFacts', { facts: [{ factId: 'team-size', value: '7' }] }),
      plan('We are 7 people now.', action('changeFact', 'team-size', '7')),
    );
    const planned = await visitor.order('We have a new colleague, we are 7 now');
    await visitor.answerPlan(planned, true);
    const { facts } = await visitor.readBid();
    expect(facts.find(({ id }) => id === 'team-size')?.value).toEqual(number(7));
  });
});

function findPlan({ decisions }: Morning) {
  return decisions.find(
    (decision): decision is MorningDecision & { kind: 'plan' } => decision.kind === 'plan',
  );
}

function describeSteps({ shift }: Morning) {
  return shift?.steps.map(({ agent, words }) => [agent, words]) ?? [];
}

function readProblems(input = '{}'): string[] {
  const { problems = [] } = JSON.parse(input) as { problems?: string[] };
  return problems;
}
