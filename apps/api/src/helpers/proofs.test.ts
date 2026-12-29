import {
  askedProofsSchema,
  type Gap,
  type GivenProof,
  type MorningDecision,
} from '@tender/contract';
import { afterEach, beforeEach, describe, expect, inject, it } from 'vitest';
import { FakeContractsFinder } from '../testing/fake-contracts-finder.js';
import { FakeFindTender } from '../testing/fake-find-tender.js';
import { FakeMailer } from '../testing/fake-mailer.js';
import { answered, FakeModel } from '../testing/fake-model.js';
import { gisTenderId, readGisRelease } from '../testing/gis-tender.js';
import { startTestApp, type TestApp } from '../testing/test-app.js';
import { createTestDatabase, runIn, type TestDatabase } from '../testing/test-database.js';
import { TestVisitor } from '../testing/test-visitor.js';

type ProofDecision = MorningDecision & { kind: 'proof' };

const inDays = (days: number) => new Date(Date.now() + days * 24 * 3_600_000).toISOString();

const tender = 'Corporate Geographic Information System (GIS)';
const mapProject = 'We built a map system for Adama city in 2025.';
const testing = 'Two people test every change before it goes live.';

const mapWords = 'We built a map system for Adama';
const testWords = 'Two people test every change';

const written = (sentences: Record<string, string>) =>
  answered({
    answers: Object.entries(sentences).map(([questionId, sentence]) => ({
      questionId,
      sentence,
      meaning: 'We show our work.',
    })),
  });

const proven = (claims: Record<string, string>) =>
  answered({
    claims: Object.entries(claims).map(([questionId, words]) => ({
      questionId,
      words,
      proof: `proof-${questionId}`,
    })),
  });

describe('proofs from the team', () => {
  let database: TestDatabase;
  let mailer: FakeMailer;
  let model: FakeModel;
  let testApp: TestApp;
  let visitor: TestVisitor;
  let bidId: string;

  beforeEach(async () => {
    database = await createTestDatabase(inject('databases').template);
    const findTender = new FakeFindTender();
    mailer = new FakeMailer();
    model = new FakeModel();
    testApp = await startTestApp({
      contractsFinder: new FakeContractsFinder(),
      databaseUrl: database.app,
      findTender,
      mailer,
      quickModels: [model, model],
    });
    visitor = await TestVisitor.start(testApp.url);
    const release = await readGisRelease(inDays(30));
    findTender.publishReleases(release);
    findTender.publishRecord(gisTenderId, release);
    await testApp.runTimer();

    model.willReply(
      answered({
        choices: [{ tenderId: gisTenderId, isOurWork: true, reason: 'Maps.', kind: 'GIS' }],
      }),
      answered({
        answers: ['needs', 'rule-quality'].map((questionId) => ({
          questionId,
          sentence: '',
          meaning: 'We have no fact.',
        })),
      }),
      answered({ claims: [] }),
      answered({ objections: [] }),
    );
    const { bids } = await visitor.work();
    bidId = bids.find(({ isExample }) => !isExample)?.id ?? '';
  });

  afterEach(async () => {
    await testApp.app.close();
    await database.drop();
  });

  async function readDecision(): Promise<ProofDecision | undefined> {
    const { decisions } = await visitor.readMorning();
    return decisions.find((decision) => decision.kind === 'proof');
  }

  async function ask(): Promise<string> {
    const response = await visitor.request('proof-requests', { method: 'POST' });
    expect(response.status).toBe(204);
    return (await readDecision())?.request?.id ?? '';
  }

  async function readGaps(requestId: string): Promise<Gap[]> {
    const response = await fetch(new URL(`/api/proof-requests/${requestId}`, testApp.url));
    const { bids } = askedProofsSchema.parse(await response.json());
    return bids.flatMap(({ gaps }) => gaps);
  }

  function give(requestId: string, proofs: readonly GivenProof[]): Promise<Response> {
    return fetch(new URL(`/api/proof-requests/${requestId}/proofs`, testApp.url), {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(proofs),
    });
  }

  const listSteps = async () => (await visitor.readMorning()).shift?.steps ?? [];

  const readSentence = async (promiseId: string) =>
    (await visitor.readBid(bidId)).promises.find(({ id }) => id === promiseId)?.draft?.sentence;

  it('asks the team once for all proofs, with one page for the answers', async () => {
    const before = await readDecision();
    expect(before).toMatchObject({ bids: [{ gaps: [{}, {}], tender }], request: null });

    const requestId = await ask();
    expect((await readDecision())?.request?.askAgainAt).not.toBeNull();
    expect((await listSteps()).at(-1)?.words).toBe('I asked our team for 2 proofs');
    const findRequest = () =>
      mailer.emails.find(
        ({ subject }) => subject === `I need a proof for 2 answers in “${tender}”`,
      );
    await expect.poll(findRequest).toBeDefined();
    expect(findRequest()?.body).toContain(`/proof/${requestId}`);

    expect(await readGaps(requestId)).toEqual(before?.bids[0]?.gaps);
    expect((await visitor.request('proof-requests', { method: 'POST' })).status).toBe(409);
  });

  it('writes both answers when the team sends both proofs together', async () => {
    const requestId = await ask();
    const gaps = await readGaps(requestId);
    model.willReply(
      written({ needs: '{proof-needs}', 'rule-quality': '{proof-rule-quality}' }),
      proven({ needs: mapWords, 'rule-quality': testWords }),
    );
    const proofs = gaps.map(({ objectionId }, index) => ({
      objectionId,
      words: [mapProject, testing][index] ?? '',
    }));
    expect((await give(requestId, proofs)).status).toBe(204);

    await expect
      .poll(async () => (await listSteps()).slice(-2))
      .toMatchObject([
        {
          words: 'Our team gave me a proof for 2 answers',
          detail: `“${mapProject}”\n“${testing}”\nI write them now.`,
        },
        { words: 'I wrote 2 answers with the new proofs' },
      ]);
    await expect.poll(() => readSentence('needs')).toBe('{proof-needs}');
    await expect.poll(() => readSentence('rule-quality')).toBe('{proof-rule-quality}');
    expect(await readGaps(requestId)).toEqual([]);
    expect(await readDecision()).toBeUndefined();
    expect((await give(requestId, proofs)).status).toBe(409);
  });

  it('lets a full sentence stand alone, and the words of the team stay the same', async () => {
    const [gap] = (await readDecision())?.bids[0]?.gaps ?? [];
    model.willReply(
      written({ needs: 'As {proof-needs} shows, we know this work.' }),
      written({ needs: '{proof-needs}' }),
      proven({ needs: mapWords }),
    );
    const proofs = [{ objectionId: gap?.objectionId, words: mapWords }];
    expect((await visitor.sendJson('POST', 'proofs', proofs)).status).toBe(204);

    await expect.poll(() => readSentence('needs')).toBe('{proof-needs}');
    expect(model.questions[1]?.input).toContain('must stand alone');
    const { facts } = await visitor.readBid(bidId);
    expect(facts.find(({ id }) => id === 'proof-needs')?.value).toEqual({
      kind: 'text',
      text: `${mapWords}.`,
    });
  });

  it('takes out a sentence that nothing proves', async () => {
    const [gap] = (await readDecision())?.bids[0]?.gaps ?? [];
    model.willReply(
      written({ needs: 'We know every map. {proof-needs} Our team has {team-size} people.' }),
      answered({
        claims: [
          { questionId: 'needs', words: 'We know every map', proof: 'none' },
          { questionId: 'needs', words: mapWords, proof: 'proof-needs' },
          { questionId: 'needs', words: 'Our team has 6 people', proof: 'team-size' },
        ],
      }),
    );
    await visitor.sendJson('POST', 'proofs', [
      { objectionId: gap?.objectionId, words: mapProject },
    ]);

    await expect
      .poll(async () => (await visitor.readBid(bidId)).promises.find(({ id }) => id === 'needs'))
      .toMatchObject({
        draft: { sentence: '{proof-needs} Our team has {team-size} people.', unproven: [] },
      });
  });

  it('writes the answer at night when the AI was busy', async () => {
    const [gap] = (await readDecision())?.bids[0]?.gaps ?? [];
    model.willReply({ kind: 'unavailable' }, { kind: 'unavailable' });
    await visitor.sendJson('POST', 'proofs', [
      { objectionId: gap?.objectionId, words: mapProject },
    ]);
    await expect
      .poll(async () => (await listSteps()).at(-1)?.words)
      .toBe('I could not write 1 answer now');
    expect((await visitor.readMorning()).isWriting).toBe(true);

    model.willReply(written({ needs: '{proof-needs}' }), proven({ needs: mapWords }));
    await visitor.work();
    expect(await readSentence('needs')).toBe('{proof-needs}');
    expect((await listSteps()).map(({ words }) => words)).toContain(
      `I wrote 1 answer with the new proofs: ${tender}`,
    );
    expect((await visitor.readMorning()).isWriting).toBe(false);
  });

  it('keeps asking for the proof that is still missing', async () => {
    const requestId = await ask();
    const [first, second] = await readGaps(requestId);
    model.willReply(written({ needs: '{proof-needs}' }), proven({ needs: mapWords }));
    await give(requestId, [{ objectionId: first?.objectionId ?? '', words: mapProject }]);
    expect(await readDecision()).toMatchObject({
      bids: [{ gaps: [second] }],
      request: { id: requestId },
    });
    await expect.poll(() => readSentence('needs')).toBe('{proof-needs}');

    const remind = async () => {
      model.willReply();
      await visitor.work();
      return (await listSteps()).filter(({ words }) => words.startsWith('I asked our team again'));
    };
    expect(await remind()).toEqual([]);
    await runIn(database.owner, "update objection set created_at = now() - interval '3 days'");
    await runIn(database.owner, "update proof_request set asked_at = now() - interval '2 days'");
    expect(await remind()).toMatchObject([{ words: 'I asked our team again for 1 proof' }]);
    expect(await remind()).toEqual([]);
  });

  it('asks again with a new email when the next work finds new gaps', async () => {
    await ask();
    await runIn(database.owner, "update objection set created_at = now() + interval '1 minute'");
    expect((await readDecision())?.request).toBeNull();
  });

  it('refuses a proof for something that nobody asked', async () => {
    const requestId = await ask();
    const stranger = crypto.randomUUID();
    expect((await give(requestId, [{ objectionId: stranger, words: testing }])).status).toBe(409);
    expect((await give(stranger, [{ objectionId: stranger, words: testing }])).status).toBe(404);
    expect((await give(requestId, [])).status).toBe(400);

    const gaps = await readGaps(requestId);
    await visitor.request(`bids/${bidId}/stop`, { method: 'POST' });
    const proofs = gaps.map(({ objectionId }) => ({ objectionId, words: mapProject }));
    expect((await give(requestId, proofs)).status).toBe(409);
    expect(await readGaps(requestId)).toEqual([]);
  });
});
