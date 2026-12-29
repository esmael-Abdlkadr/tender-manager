import {
  type Morning,
  type MorningDecision,
  type PromiseApprovalRequest,
  startedBidSchema,
} from '@tender/contract';
import { instant, money } from '@tender/engine';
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

const choice = (isOurWork: boolean) =>
  answered({
    choices: [
      { tenderId: gisTenderId, isOurWork, reason: 'The council needs a map system.', kind: 'GIS' },
    ],
  });

const weakAnswer = 'Our past project was a {past-project}.';
const betterAnswer = 'Our past project was a {past-project}. Our team has {team-size} people.';

const answers = (needs: string) =>
  answered({
    answers: [
      { questionId: 'needs', sentence: needs, meaning: 'We show our work.' },
      { questionId: 'rule-quality', sentence: 'We are {team-size} people.', meaning: 'Our team.' },
    ],
  });

const objection = {
  questionId: 'needs',
  reason: 'You do not say who does the work.',
  quote: 'Corporate Geographic Information System (GIS)',
  canFixWithFacts: true,
};

const claims = (...rest: object[]) =>
  answered({
    claims: [{ questionId: 'needs', words: 'Our past project', proof: 'past-project' }, ...rest],
  });

const quality = { questionId: 'rule-quality', words: '6 people', proof: 'team-size' };

describe('the night work', () => {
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
      quickModels: [model],
    });
    visitor = await TestVisitor.start(testApp.url);

    const release = await readGisRelease(inDays(30));
    findTender.publishReleases(release);
    findTender.publishRecord(gisTenderId, release);
    await testApp.runTimer();
  });

  afterEach(async () => {
    await testApp.app.close();
    await database.drop();
  });

  function workOnTheNewTender(...more: Parameters<FakeModel['willReply']>): Promise<Morning> {
    model.willReply(choice(true), answers(weakAnswer), claims(quality), ...more);
    return visitor.work();
  }

  function newBidOf({ bids }: Morning): string {
    return bids.find(({ isExample }) => !isExample)?.id ?? '';
  }

  it('starts a bid, attacks it, fixes it, and asks for one yes', async () => {
    const morning = await workOnTheNewTender(
      answered({ objections: [objection] }),
      answered({
        answers: [{ questionId: 'needs', sentence: betterAnswer, meaning: 'We name our team.' }],
      }),
      claims({ questionId: 'needs', words: 'Our team has 6 people', proof: 'team-size' }),
    );

    expect(morning.shift?.state).toBe('done');
    expect(morning.shift?.steps.map(({ agent, words }) => [agent, words])).toMatchSnapshot();

    const bid = await visitor.readBid(newBidOf(morning));
    expect(bid.promises.map(({ draft, id }) => [id, draft?.model, draft?.sentence])).toEqual([
      ['needs', 'fake-model', betterAnswer],
      ['price', 'code', 'Our total price is {price} without VAT.'],
      ['start', 'code', 'We can start on {contract-start}.'],
      ['rule-quality', 'fake-model', 'We are {team-size} people.'],
      ['deadline', 'code', 'We send our offer before {last-day}.'],
    ]);
    expect(bid.objections).toMatchObject([{ promiseId: 'needs', isFixed: true }]);
    expect(bid.facts.find(({ id }) => id === 'price')?.value).toEqual(money(219_997));
  });

  it('shows who won such jobs before, next to our price', async () => {
    contractsFinder.willFind(
      [50, 100, 150, 200, 250].map((price) => pastContract('GIS', 'Esri', price * 1000)),
    );
    const { shift } = await workOnTheNewTender(answered({ objections: [] }));
    const study = shift?.steps.find(({ agent }) => agent === 'researcher');
    expect(study?.words).toBe('Who won jobs like “GIS” before?');
    expect(study?.detail).toContain('Our price is 219,997 GBP. 4 of the 5 winners were cheaper.');
  });

  it('asks the buyer agent only about answers that code cannot compare', async () => {
    await workOnTheNewTender(answered({ objections: [] }));

    const input = model.questions.at(-2)?.input ?? '';
    const ids = [...input.matchAll(/"id":\s*"([^"]+)"/g)].map(([, id]) => id);
    expect(ids).toEqual(['needs', 'rule-quality']);
  });

  it('approves everything that code can prove with one yes', async () => {
    const morning = await workOnTheNewTender(answered({ objections: [] }));
    const bidId = newBidOf(morning);
    const approvals = readApprovals(morning, bidId);
    expect(approvals.map(({ promiseId }) => promiseId)).toEqual(['price', 'start', 'deadline']);

    const response = await visitor.sendJson('POST', `bids/${bidId}/approvals`, approvals);
    expect(response.status).toBe(204);

    const { promises } = await visitor.readBid(bidId);
    expect(promises.filter(({ status }) => status.kind === 'safe').map(({ id }) => id)).toEqual([
      'price',
      'start',
      'deadline',
    ]);
    const again = await visitor.sendJson('POST', `bids/${bidId}/approvals`, approvals);
    expect(again.status).toBe(409);
  });

  it('approves nothing when one sentence of the list is old', async () => {
    const morning = await workOnTheNewTender(answered({ objections: [] }));
    const bidId = newBidOf(morning);
    const approvals = readApprovals(morning, bidId);
    await visitor.changeFact('team-free-from', instant('2027-03-15T00:00:00Z'));

    const response = await visitor.sendJson('POST', `bids/${bidId}/approvals`, approvals);
    expect(response.status).toBe(409);
    const { promises } = await visitor.readBid(bidId);
    expect(promises.every(({ approvalVersion }) => approvalVersion === 0)).toBe(true);
  });

  it('sees that two projects start too close to each other and asks the second buyer', async () => {
    const { decisions } = await workOnTheNewTender(answered({ objections: [] }));
    const clash = decisions.find(isClash);
    expect(clash).toMatchObject({
      first: { tender: 'Finance system' },
      second: { tender: 'Corporate Geographic Information System (GIS)' },
      weeks: 2,
      neededWeeks: 8,
      laterStart: '2027-05-26T23:00:00.000Z',
      canAsk: true,
    });
    const bidId = clash?.second.bidId ?? '';

    mailer.willAnswer();
    const asked = await visitor.sendJson('POST', `bids/${bidId}/later-start`, {
      startsAt: clash?.laterStart,
    });
    expect(asked.status).toBe(204);
    const { questions } = await visitor.readBid(bidId);
    expect(questions).toMatchObject([{ helper: 'buyer', isAgreed: null }]);
    expect((await visitor.readMorning()).decisions.some(isClash)).toBe(false);

    await visitor.sendJson('POST', `answers/${questions[0]?.id}`, {
      isAgreed: true,
      offer: null,
      words: null,
    });
    const { rules } = await visitor.readBid(bidId);
    expect(rules.find(({ id }) => id === 'contract-start')).toMatchObject({
      version: 2,
      value: { time: '2027-05-26T23:00:00.000Z' },
    });
    expect((await visitor.readMorning()).decisions.some(isClash)).toBe(false);
  });

  it('sends one email when one change of the company breaks two bids', async () => {
    await workOnTheNewTender(answered({ objections: [] }));
    await expect.poll(() => mailer.emails.at(-1)?.subject).toContain('Good morning');
    mailer.willAnswer();

    await visitor.changeFact('team-free-from', instant('2027-06-01T00:00:00Z'));
    await expect.poll(() => mailer.emails).toHaveLength(1);
    const [email] = mailer.emails;
    expect(email?.subject).toBe('One change breaks 2 bids: Team is free from');
    expect(email?.body).toMatch(/Finance system.*Broken.*Geographic.*Broken/s);
  });

  it('saves two bids with one yes when the same change broke both', async () => {
    const morning = await workOnTheNewTender(answered({ objections: [] }));
    const bidId = newBidOf(morning);
    const approvals = readApprovals(morning, bidId);
    await visitor.sendJson('POST', `bids/${bidId}/approvals`, approvals);
    await visitor.changeFact('team-free-from', instant('2027-06-01T00:00:00Z'));

    const rescues = (await visitor.readMorning()).decisions.filter(isRescue);
    expect(rescues).toMatchObject([
      {
        tender: 'Finance system',
        plans: [
          { moves: [{ by: 'team' }], alsoSaves: ['Corporate Geographic Information System (GIS)'] },
          { moves: [{ by: 'buyer' }], alsoSaves: [] },
        ],
      },
    ]);

    mailer.willAnswer();
    await visitor.sendJson('POST', `bids/${rescues[0]?.bidId}/rescue`, {
      planId: rescues[0]?.plans[0]?.id,
    });
    const waiting = await visitor.readMorning();
    expect(waiting.decisions.filter(isRescue)).toEqual([]);
    const question = waiting.decisions.find((item) => item.kind === 'answer')?.question;

    await visitor.sendJson('POST', `answers/${question?.id}`, {
      isAgreed: true,
      offer: null,
      words: null,
    });
    const start = (await visitor.readBid(bidId)).promises.find(({ id }) => id === 'start');
    expect(start?.status.kind).toBe('safe');
    expect((await visitor.readMorning()).bids.map(({ brokenCount }) => brokenCount)).toEqual([
      0, 0,
    ]);
  });

  it('writes a better answer when a person gives a proof', async () => {
    const morning = await workOnTheNewTender(
      answered({ objections: [{ ...objection, canFixWithFacts: false }] }),
    );
    const bidId = newBidOf(morning);
    const gap = morning.decisions.find((item) => item.kind === 'proof')?.bids[0]?.gaps[0];
    expect(gap?.reason).toBe(objection.reason);

    model.willReply(
      answered({
        answers: [
          {
            questionId: 'needs',
            sentence: 'We did work like this before. {proof-needs}',
            meaning: 'We name a map project.',
          },
        ],
      }),
      answered({
        claims: [
          { questionId: 'needs', words: 'We did work like this before', proof: 'proof-needs' },
          { questionId: 'needs', words: 'We built a map system', proof: 'proof-needs' },
        ],
      }),
    );
    const response = await visitor.sendJson('POST', 'proofs', [
      { objectionId: gap?.objectionId, words: 'We built a map system for Adama city.' },
    ]);
    expect(response.status).toBe(204);

    await expect
      .poll(async () => (await visitor.readBid(bidId)).promises[0]?.draft?.sentence)
      .toBe('We did work like this before. {proof-needs}');
    const bid = await visitor.readBid(bidId);
    expect(bid.objections).toMatchObject([{ isFixed: true }]);
    expect(bid.facts.find(({ id }) => id === 'proof-needs')?.value).toEqual({
      kind: 'text',
      text: 'We built a map system for Adama city.',
    });
  });

  it('leaves a question empty and asks for a proof when no fact answers it', async () => {
    model.willReply(
      choice(true),
      answers(''),
      answered({ claims: [quality] }),
      answered({ objections: [] }),
    );
    const morning = await visitor.work();
    const bid = await visitor.readBid(newBidOf(morning));

    expect(bid.promises.find(({ id }) => id === 'needs')?.draft).toBeNull();
    expect(morning.decisions.find((item) => item.kind === 'proof')?.bids[0]?.gaps).toMatchObject([
      { reason: 'No company fact answers this question, so I left it empty.' },
    ]);
    expect(morning.shift?.steps.find(({ agent }) => agent === 'writer')?.detail).toBe(
      'Every claim has a company fact behind it. I left 1 question empty, because no company fact answers it.',
    );
  });

  it('starts one bid when a person asks for it', async () => {
    model.willReply(answers(weakAnswer), claims(quality));
    const path = `scout/tenders/${gisTenderId}/bid`;
    const response = await visitor.request(path, { method: 'POST' });
    expect(response.status).toBe(201);
    const { bidId } = startedBidSchema.parse(await response.json());

    await expect.poll(async () => (await visitor.readBid(bidId)).firstDraft?.state).toBe('done');
    const { tenders } = await visitor.readScout();
    expect(tenders).toMatchObject([{ id: gisTenderId, bidId }]);
    expect((await visitor.request(path, { method: 'POST' })).status).toBe(409);
    expect((await visitor.request('scout/tenders/no/bid', { method: 'POST' })).status).toBe(404);
  });

  it('leaves a tender that is not our work', async () => {
    model.willReply(choice(false));
    const { bids, shift } = await visitor.work();

    expect(bids).toHaveLength(1);
    expect(shift?.steps.map(({ detail }) => detail)).toContain(
      'Corporate Geographic Information System (GIS): The council needs a map system.',
    );
  });

  it('asks for nothing that can still change while it works', async () => {
    const reply = Promise.withResolvers<Reply>();
    model.willReply(reply.promise);
    await visitor.request('morning/shift', { method: 'POST' });
    const during = await visitor.readMorning();
    expect(during.shift?.state).toBe('working');
    expect(during.decisions).toEqual([]);

    reply.resolve(choice(false));
    await expect.poll(async () => (await visitor.readMorning()).shift?.state).toBe('done');
    const { decisions } = await visitor.readMorning();
    expect(decisions.map(({ kind }) => kind)).toEqual(['approve']);
  });

  it('starts no bid twice', async () => {
    await workOnTheNewTender(answered({ objections: [] }));
    model.willReply();
    const { bids, shift } = await visitor.work();

    expect(bids).toHaveLength(2);
    expect(shift?.state).toBe('done');
    expect(model.questions.map(({ input }) => Object.keys(JSON.parse(input) as object))).toEqual([
      ['company'],
    ]);
  });

  it('finishes the night when the AI and the tender site are down', async () => {
    findTender.goDown();
    model.willReply(choice(true));
    const { bids, shift } = await visitor.work();

    expect(bids).toHaveLength(1);
    expect(shift?.state).toBe('done');
    expect(shift?.steps.at(1)?.words).toBe(
      'I could not start a bid: Corporate Geographic Information System (GIS)',
    );
  });

  it('works once in the night for a person who said yes', async () => {
    model.willReply(choice(false));
    expect((await testApp.runTimer()).nightShifts).toBe(0);

    await visitor.sendJson('PUT', 'morning/work', { worksAlone: true });
    mailer.willAnswer();
    expect((await testApp.runTimer()).nightShifts).toBe(1);
    expect((await testApp.runTimer()).nightShifts).toBe(0);
    expect((await visitor.readMorning()).worksAlone).toBe(true);

    await expect.poll(() => mailer.emails).toHaveLength(1);
    expect(mailer.emails).toMatchSnapshot();
  });
});

function readApprovals({ decisions }: Morning, bidId: string): PromiseApprovalRequest[] {
  return decisions.flatMap((decision) =>
    decision.kind === 'approve'
      ? decision.bids.filter((bid) => bid.bidId === bidId).flatMap(({ approvals }) => approvals)
      : [],
  );
}

function isRescue(decision: MorningDecision): decision is MorningDecision & { kind: 'rescue' } {
  return decision.kind === 'rescue';
}

function isClash(decision: MorningDecision): decision is MorningDecision & { kind: 'clash' } {
  return decision.kind === 'clash';
}
