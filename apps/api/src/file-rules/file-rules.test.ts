import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { type Bid, type FileReading, uploadSchema } from '@tender/contract';
import { sql } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, inject, it } from 'vitest';
import { Database } from '../db/database.js';
import { aiAnswer, fileReading } from '../db/schema.js';
import { FakeFindTender } from '../testing/fake-find-tender.js';
import { FakeMailer } from '../testing/fake-mailer.js';
import { answered, FakeModel } from '../testing/fake-model.js';
import { startTestApp, type TestApp } from '../testing/test-app.js';
import { createTestDatabase, type TestDatabase } from '../testing/test-database.js';
import { pdf, TestVisitor } from '../testing/test-visitor.js';
import { waitFor } from '../testing/wait-for.js';

const exampleContent = await readFile(
  join(import.meta.dirname, '../../../web/public/example-buyer-file.pdf'),
);
const insuranceQuote =
  'The supplier must have cyber insurance of at least £2,000,000 on the day the contract starts.';
const dataQuote =
  'The supplier must move the finance data of every school from the old system before the first day of the contract.';

const insurance = {
  ruleId: 'insurance-limit',
  title: 'Cyber insurance',
  value: '£2,000,000',
  quotes: [
    {
      sectionId: 'page-2',
      text: insuranceQuote,
      limit: { subject: 'Cyber insurance', operator: 'atLeast', amount: 2_000_000 },
    },
  ],
  otherWay: null,
};
const oldData = {
  ruleId: 'new',
  title: 'Old data',
  value: 'Move it before the start',
  quotes: [{ sectionId: 'page-2', text: dataQuote, limit: null }],
  otherWay: null,
};
const sameMarks = {
  ruleId: 'quality-and-price',
  title: 'Quality and price',
  value: '60/40',
  quotes: [
    {
      sectionId: 'page-1',
      text: 'Quality gives 60% of the marks and price gives 40% of the marks.',
      limit: null,
    },
  ],
  otherWay: null,
};
const fileAnswer = answered({ rules: [insurance, oldData, sameMarks] });

describe('the rules in a file of the buyer', () => {
  let database: TestDatabase;
  let findTender: FakeFindTender;
  let mailer: FakeMailer;
  let model: FakeModel;
  let testApp: TestApp;
  let visitor: TestVisitor;

  beforeEach(async () => {
    database = await createTestDatabase(inject('databases').template);
    await database.forgetAiAnswers();
    findTender = new FakeFindTender();
    mailer = new FakeMailer();
    model = new FakeModel();
    testApp = await startTestApp({
      databaseUrl: database.app,
      findTender,
      mailer,
      models: [model],
    });
    visitor = await TestVisitor.start(testApp.url);
  });

  afterEach(async () => {
    await testApp.app.close();
    await database.drop();
  });

  async function addFile(file = new File([exampleContent], 'Document 1.pdf')): Promise<string> {
    return uploadSchema.parse(await (await visitor.upload(file)).json()).id;
  }

  function startReading(uploadId: string, from = visitor): Promise<Response> {
    return from.request(`bids/${from.bidId}/files/${uploadId}/reading`, { method: 'POST' });
  }

  function finishReading(uploadId: string): Promise<FileReading> {
    return waitFor(async () => {
      const upload = (await visitor.listUploads()).find(({ id }) => id === uploadId);
      if (!upload?.reading || upload.reading.state === 'reading') {
        throw new Error('The agent is still reading');
      }
      return upload.reading;
    });
  }

  async function readFileOfBuyer(): Promise<string> {
    model.willReply(fileAnswer);
    const uploadId = await addFile();
    expect((await startReading(uploadId)).status).toBe(202);
    await finishReading(uploadId);
    return uploadId;
  }

  function useRules(uploadId: string, ruleIds: string[], from = visitor): Promise<Response> {
    return from.sendJson('POST', `bids/${from.bidId}/rules`, { uploadId, ruleIds });
  }

  function answerRule(sentence: string, version = 1): Promise<Response> {
    return visitor.sendJson('POST', `bids/${visitor.bidId}/rules/rule-old-data/answer`, {
      sentence,
      sourceVersions: { 'rule-old-data': version, 'cyber-insurance': 1 },
    });
  }

  function findPromise({ promises }: Bid, promiseId: string) {
    return promises.find(({ id }) => id === promiseId);
  }

  it('shows only what is different, with the page, and changes nothing yet', async () => {
    const before = await visitor.readBid();
    const uploadId = await readFileOfBuyer();

    const reading = await finishReading(uploadId);
    expect(reading).toMatchObject({ state: 'done', readPages: 3, pageCount: 3, isUsed: false });
    expect(reading.rules).toEqual([
      {
        id: 'insurance-limit',
        title: 'Cyber insurance',
        before: { kind: 'money', pence: 100_000_000 },
        value: { kind: 'money', pence: 200_000_000 },
        quotes: insurance.quotes,
        otherWay: null,
      },
      {
        id: 'rule-old-data',
        title: 'Old data',
        before: null,
        value: { kind: 'text', text: 'Move it before the start' },
        quotes: oldData.quotes,
        otherWay: null,
      },
    ]);
    expect(await visitor.readBid()).toEqual(before);
  });

  it('opens the promises that the chosen rules hit, and tells the team', async () => {
    const uploadId = await readFileOfBuyer();
    expect(findPromise(await visitor.readBid(), 'insurance')?.status.kind).toBe('safe');

    expect((await useRules(uploadId, ['insurance-limit', 'rule-old-data'])).status).toBe(204);

    const bid = await visitor.readBid();
    expect(findPromise(bid, 'insurance')?.status.kind).toBe('broken');
    expect(findPromise(bid, 'team')?.status.kind).toBe('safe');
    expect(bid.readiness).toMatchObject({
      hasUnreadFile: false,
      unansweredRules: ['rule-old-data'],
    });
    expect(bid.fileNews?.check?.note).toBe(
      'You used rules from Document 1.pdf: Cyber insurance, Old data.',
    );
    await waitFor(() => {
      expect(mailer.emails.at(-1)?.body).toContain(
        '- Cyber insurance: 1,000,000 GBP → 2,000,000 GBP',
      );
    });
    const activity = await visitor.readActivity();
    expect(activity.find(({ kind }) => kind === 'rules')).toMatchObject({
      fileName: 'Document 1.pdf',
      titles: ['Cyber insurance', 'Old data'],
    });
    expect(activity.find(({ kind }) => kind === 'notice')).toMatchObject({
      changedRules: expect.not.arrayContaining(['Cyber insurance']) as string[],
    });
  });

  it('is safe again when our insurance is high enough and a person approves', async () => {
    await useRules(await readFileOfBuyer(), ['insurance-limit']);
    await visitor.sendJson('PUT', 'facts/cyber-insurance', {
      version: 1,
      value: { kind: 'money', pence: 200_000_000 },
    });

    const bid = await visitor.readBid();
    const promise = findPromise(bid, 'insurance');
    expect(promise?.status.kind).toBe('checkAgain');
    expect(promise && (await visitor.approve(bid, promise)).status).toBe(204);
    expect(findPromise(await visitor.readBid(), 'insurance')?.status.kind).toBe('safe');
  });

  it('uses the rules of one file only once', async () => {
    const uploadId = await readFileOfBuyer();
    const responses = await Promise.all([
      useRules(uploadId, ['insurance-limit']),
      useRules(uploadId, ['insurance-limit']),
    ]);

    expect(responses.map(({ status }) => status).sort()).toEqual([204, 409]);
    expect((await finishReading(uploadId)).isUsed).toBe(true);
  });

  it('refuses a rule that the agent did not find', async () => {
    const uploadId = await readFileOfBuyer();

    expect((await useRules(uploadId, ['last-day'])).status).toBe(409);
    expect((await useRules(uploadId, [])).status).toBe(400);
  });

  it('lets a person answer a new rule', async () => {
    await useRules(await readFileOfBuyer(), ['rule-old-data']);

    expect((await answerRule('We move the data of 12 schools.')).status).toBe(422);
    expect((await answerRule('We move all old data in March.', 2)).status).toBe(409);
    expect((await answerRule('We move all old data in March.')).status).toBe(204);
    expect((await answerRule('We move all old data in March.')).status).toBe(409);

    const bid = await visitor.readBid();
    expect(bid.readiness.unansweredRules).toEqual([]);
    expect(bid.promises.at(-1)).toMatchObject({
      id: 'rule-old-data',
      title: 'Old data',
      status: { kind: 'safe' },
      wording: { sentence: 'We move all old data in March.' },
    });
    expect((await visitor.readActivity()).filter(({ kind }) => kind === 'approval')).toHaveLength(
      1,
    );
  });

  it('accepts a company fact in the answer to a new rule only while the fact is the same', async () => {
    await useRules(await readFileOfBuyer(), ['rule-old-data']);
    const sentence = 'Our insurance of {cyber-insurance} covers the move.';
    const value = { kind: 'money', pence: 300_000_000 };

    await visitor.sendJson('PUT', 'facts/cyber-insurance', { version: 1, value });
    expect((await answerRule(sentence)).status).toBe(409);
    expect((await answerRule('We move all old data in March.')).status).toBe(204);
  });

  it('keeps the first draft open when a person uses a file of the buyer', async () => {
    await visitor.writeFirstDraft();
    await waitFor(async () => {
      expect((await visitor.readBid()).firstDraft?.state).toBe('failed');
    });

    expect((await useRules(await readFileOfBuyer(), ['insurance-limit'])).status).toBe(204);

    const bid = await visitor.readBid();
    expect(bid.firstDraft).toEqual({ state: 'failed', failure: 'noAnswer' });
    expect(bid.rules.find(({ id }) => id === 'insurance-limit')?.before).not.toBeNull();
  });

  it('answers a new rule with a limit only after somebody checked the limit', async () => {
    const quote = { ...insurance.quotes[0], sectionId: 'page-2' };
    model.willReply(answered({ rules: [{ ...oldData, quotes: [quote] }] }));
    const uploadId = await addFile();
    await startReading(uploadId);
    await finishReading(uploadId);
    await useRules(uploadId, ['rule-old-data']);

    expect((await answerRule('We are insured.')).status).toBe(204);
    expect((await visitor.readBid()).promises.at(-1)?.status).toMatchObject({
      kind: 'checkAgain',
      reasons: [{ kind: 'limitNotChecked', sourceId: 'rule-old-data' }],
    });
  });

  it('keeps the rules of a file after the next notice, until the buyer changes them', async () => {
    const uploadId = await readFileOfBuyer();
    await useRules(uploadId, ['insurance-limit']);
    const change = 'Cyber and Data Protection Insurance = £3m';
    findTender.publish({
      id: '119999-2026',
      date: '2026-12-30T10:00:00Z',
      tender: { amendments: [{ description: change }] },
    });
    model.willReply(
      answered({
        rules: [
          {
            ...insurance,
            value: '£3m',
            quotes: [{ sectionId: 'message', text: change, limit: null }],
          },
        ],
      }),
    );
    expect(await testApp.runTimer()).toMatchObject({ newNotices: 1, failures: 0 });
    const other = await TestVisitor.start(testApp.url);
    for (const person of [visitor, other]) {
      const body = { noticeId: '119999-2026' };
      expect((await person.sendJson('POST', `bids/${person.bidId}/notice`, body)).status).toBe(204);
    }

    const findRule = ({ rules }: Bid) => rules.find(({ id }) => id === 'insurance-limit');
    expect(findRule(await visitor.readBid())).toMatchObject({
      version: 3,
      before: { pence: 200_000_000 },
      value: { pence: 300_000_000 },
    });
    expect(findRule(await other.readBid())).toMatchObject({
      version: 2,
      before: { pence: 100_000_000 },
      value: { pence: 300_000_000 },
    });

    model.willReply(answered({ rules: [] }));
    expect((await useRules(uploadId, ['rule-old-data'])).status).toBe(409);
    expect((await startReading(uploadId)).status).toBe(202);
    expect(await finishReading(uploadId)).toMatchObject({
      noticeId: '119999-2026',
      rules: [],
      isUsed: false,
    });
  });

  it('forgets the rules of a file when the demo starts again', async () => {
    const uploadId = await readFileOfBuyer();
    await useRules(uploadId, ['insurance-limit', 'rule-old-data']);

    await visitor.replay();

    const bid = await visitor.readBid();
    expect(findPromise(bid, 'insurance')?.status.kind).toBe('safe');
    expect(bid.rules.map(({ id }) => id)).not.toContain('rule-old-data');
    expect((await useRules(uploadId, ['insurance-limit'])).status).toBe(204);
  });

  it('never mixes the files and the rules of two visitors', async () => {
    const uploadId = await readFileOfBuyer();
    const other = await TestVisitor.start(testApp.url);

    expect((await startReading(uploadId, other)).status).toBe(404);
    expect((await useRules(uploadId, ['insurance-limit'], other)).status).toBe(404);
    await useRules(uploadId, ['insurance-limit']);
    expect(findPromise(await other.readBid(), 'insurance')?.status.kind).toBe('safe');
  });

  it('keeps nothing of a file that is removed', async () => {
    const uploadId = await readFileOfBuyer();
    await visitor.request(`uploads/${uploadId}`, { method: 'DELETE' });

    const { answers, readings } = await testApp.app
      .get(Database)
      .asVisitor(visitor.id, async (tx) => ({
        answers: await tx.$count(aiAnswer, sql`${aiAnswer.answer}::text like '%2,000,000%'`),
        readings: await tx.$count(fileReading),
      }));
    expect({ answers, readings }).toEqual({ answers: 0, readings: 0 });
  });

  it('asks the model once when a person clicks two times', async () => {
    model.willReply(fileAnswer, fileAnswer);
    const uploadId = await addFile();
    await Promise.all([startReading(uploadId), startReading(uploadId)]);
    await finishReading(uploadId);
    await startReading(uploadId);

    expect((await finishReading(uploadId)).state).toBe('done');
    expect(model.questions).toHaveLength(1);
  });

  it('says why it could not read, and tries again when a person asks', async () => {
    const broken = await addFile(pdf('broken.pdf'));
    await startReading(broken);
    expect(await finishReading(broken)).toMatchObject({ state: 'failed', failure: 'cannotOpen' });

    model.willReply({ kind: 'busy' });
    const uploadId = await addFile();
    await startReading(uploadId);
    expect(await finishReading(uploadId)).toMatchObject({ state: 'failed', failure: 'busy' });

    model.willReply(fileAnswer);
    await startReading(uploadId);
    await waitFor(async () => {
      expect((await finishReading(uploadId)).state).toBe('done');
    });
  });

  it('refuses an answer that is not written in the file', async () => {
    const invented = { ...oldData, quotes: [{ ...oldData.quotes[0], text: 'Send us flowers.' }] };
    model.willReply(answered({ rules: [invented] }));
    const uploadId = await addFile();
    await startReading(uploadId);

    expect(await finishReading(uploadId)).toMatchObject({ failure: 'noAnswer', rules: [] });
  });

  it('can start again when the server stopped in the middle', async () => {
    const uploadId = await addFile();
    await testApp.app.get(Database).asVisitor(visitor.id, async (tx) => {
      await tx.insert(fileReading).values({
        uploadId,
        visitorId: visitor.id,
        noticeId: '118818-2026',
        startedAt: sql`now() - interval '4 minutes'`,
      });
    });
    expect(await finishReading(uploadId)).toMatchObject({ state: 'failed', failure: 'noAnswer' });

    model.willReply(fileAnswer);
    await startReading(uploadId);
    await waitFor(async () => {
      expect((await finishReading(uploadId)).state).toBe('done');
    });
  });
});
