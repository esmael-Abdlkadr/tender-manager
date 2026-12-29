import type { Bid, EmailState } from '@tender/contract';
import { sql } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, inject, it } from 'vitest';
import { Database } from '../db/database.js';
import { email } from '../db/schema.js';
import { FakeFindTender } from '../testing/fake-find-tender.js';
import { FakeMailer } from '../testing/fake-mailer.js';
import { answered, FakeModel } from '../testing/fake-model.js';
import { startTestApp, type TestApp } from '../testing/test-app.js';
import { createTestDatabase, type TestDatabase } from '../testing/test-database.js';
import { TestVisitor } from '../testing/test-visitor.js';
import { waitFor } from '../testing/wait-for.js';

const message = 'The last day to send your tender is now 20 January 2027.';

const earlierDeadline = {
  id: '119999-2026',
  date: '2026-12-30T10:00:00Z',
  tender: {
    tenderPeriod: { endDate: '2027-01-20T12:00:00Z' },
    amendments: [{ description: message }],
  },
};

const deadlineReading = answered({
  rules: [
    {
      ruleId: 'last-day',
      title: 'Last day to send',
      value: '2027-01-20T12:00:00Z',
      quotes: [
        { sectionId: 'last-day', text: '2027-01-20T12:00:00Z', limit: null },
        { sectionId: 'message', text: message, limit: null },
      ],
      otherWay: null,
    },
  ],
});

describe('watching a tender', () => {
  let database: TestDatabase;
  let findTender: FakeFindTender;
  let mailer: FakeMailer;
  let model: FakeModel;
  let testApp: TestApp;
  let visitor: TestVisitor;

  beforeEach(async () => {
    database = await createTestDatabase(inject('databases').template);
    findTender = new FakeFindTender();
    model = new FakeModel();
    mailer = new FakeMailer();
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

  function useNotice(noticeId: string): Promise<Response> {
    return visitor.sendJson('POST', `bids/${visitor.bidId}/notice`, { noticeId });
  }

  async function readEmailStates(): Promise<EmailState[]> {
    const emails = await testApp.app.get(Database).asSystem((tx) => tx.select().from(email));
    return emails.map(({ state }) => state);
  }

  async function waitHalfAnHour(): Promise<void> {
    await testApp.app
      .get(Database)
      .asSystem((tx) => tx.update(email).set({ touchedAt: sql`now() - interval '30 minutes'` }));
  }

  function openPromises({ readiness }: Bid): readonly string[] {
    return readiness.openPromises;
  }

  it('saves the time of the check when nothing is new', async () => {
    expect((await visitor.readBid()).watch).toEqual({ checkedAt: null, newerNotice: null });

    expect(await testApp.runTimer()).toMatchObject({
      checkedTenders: 1,
      newNotices: 0,
      failures: 0,
    });

    const { watch } = await visitor.readBid();
    expect(Date.parse(watch.checkedAt ?? '')).toBeGreaterThan(Date.now() - 60_000);
    expect(watch.newerNotice).toBeNull();
    expect(model.questions).toEqual([]);
  });

  it('reads a new notice and moves the bid only when the person says so', async () => {
    findTender.publish(earlierDeadline);
    model.willReply(deadlineReading);

    expect(await testApp.runTimer()).toMatchObject({ newNotices: 1, failures: 0 });

    const before = await visitor.readBid();
    expect(before.notice.id).toBe('118818-2026');
    expect(before.readiness).toMatchObject({ isReady: false, hasNewerNotice: true });
    expect(before.watch.newerNotice).toMatchObject({ id: earlierDeadline.id, isRead: true });
    expect(openPromises(before)).toEqual(['price', 'functions', 'finance']);

    expect((await useNotice(earlierDeadline.id)).status).toBe(204);

    const after = await visitor.readBid();
    expect(after.notice).toMatchObject({
      id: earlierDeadline.id,
      closesAt: '2027-01-20T12:00:00.000Z',
    });
    expect(after.watch.newerNotice).toBeNull();
    expect(after.fileNews).toBeNull();
    expect(after.unexplainedChanges).toEqual([]);
    expect(openPromises(after)).toContain('deadline');
    expect(after.promises.every(({ draft }) => draft === null)).toBe(true);
    expect((await useNotice(earlierDeadline.id)).status).toBe(409);
  });

  it('brings the notices one after the other after the first draft', async () => {
    await database.forgetAiAnswers();
    findTender.publish(earlierDeadline);
    model.willReply(deadlineReading);
    await testApp.runTimer();
    await visitor.writeFirstDraft();
    const draft = await waitFor(async () => {
      const bid = await visitor.readBid();
      expect(bid.firstDraft?.state).toBe('failed');
      return bid;
    });
    for (const promise of draft.promises) {
      const sentence = 'Yes, we can do this.';
      expect((await visitor.approve(draft, promise, { sentence })).status).toBe(204);
    }

    expect((await visitor.readBid()).watch.newerNotice).toMatchObject({ id: '118818-2026' });
    expect((await useNotice(earlierDeadline.id)).status).toBe(409);
    expect((await useNotice('118818-2026')).status).toBe(204);

    const change = await visitor.readBid();
    expect(change.firstDraft).toBeNull();
    expect(openPromises(change)).toEqual(['price', 'functions', 'finance']);
    expect(change.watch.newerNotice).toMatchObject({ id: earlierDeadline.id, isRead: true });
    expect((await useNotice(earlierDeadline.id)).status).toBe(204);
    expect((await visitor.readBid()).watch.newerNotice).toBeNull();
  });

  it('never accepts an old sentence for a limit that nobody checked', async () => {
    const quote = 'Tenderers must hold a credit score above 70.';
    findTender.publish({ ...earlierDeadline, tender: { amendments: [{ description: quote }] } });
    model.willReply(
      answered({
        rules: [
          {
            ruleId: 'finance-check',
            title: 'Finance check',
            value: 'One limit',
            quotes: [
              {
                sectionId: 'message',
                text: quote,
                limit: { subject: 'Credit score', operator: 'above', amount: 70 },
              },
            ],
            otherWay: null,
          },
        ],
      }),
    );
    await testApp.runTimer();
    await useNotice(earlierDeadline.id);

    const bid = await visitor.readBid();
    const finance = bid.promises.find(({ id }) => id === 'finance');
    if (!finance) {
      throw new Error('The bid has no finance promise');
    }
    const response = await visitor.approve(bid, finance);

    expect(response.status).toBe(422);
    expect(await response.json()).toMatchObject({
      status: {
        kind: 'checkAgain',
        reasons: [{ kind: 'limitNotChecked', sourceId: 'finance-check' }],
      },
    });
  });

  it('says that a notice is not read while the model is busy, then reads it later', async () => {
    findTender.publish(earlierDeadline);
    model.willReply({ kind: 'busy' });

    expect(await testApp.runTimer()).toMatchObject({ checkedTenders: 1, failures: 1 });

    const { readiness, watch } = await visitor.readBid();
    expect(readiness.hasNewerNotice).toBe(true);
    expect(watch.newerNotice).toMatchObject({ id: earlierDeadline.id, isRead: false });
    expect((await useNotice(earlierDeadline.id)).status).toBe(409);

    model.willReply(deadlineReading);
    expect(await testApp.runTimer()).toMatchObject({ failures: 0 });
    expect((await visitor.readBid()).watch.newerNotice?.isRead).toBe(true);
  });

  it('sends one email when it finds a notice and one when it understands it', async () => {
    findTender.publish(earlierDeadline);
    model.willReply({ kind: 'busy' }, { kind: 'busy' }, deadlineReading);

    for (let run = 1; run <= 4; run += 1) {
      await testApp.runTimer();
      await waitFor(() => {
        expect(mailer.emails).toHaveLength(run < 3 ? 1 : 2);
      });
    }

    const [found, understood] = mailer.emails;
    expect(found?.subject).toBe(
      'New notice from the buyer: Finance system, The First Federation Trust',
    );
    expect(found?.body).toContain('a new notice on 30 December.');
    expect(found?.body).toContain('Please open it yourself.');
    expect(understood?.body).toContain(
      '- Last day to send: 22 January 2027, 12:00 → 20 January 2027, 12:00',
    );
    expect((await visitor.readActivity()).filter(({ kind }) => kind === 'email')).toEqual([]);
  });

  it.each([
    { answer: 'failed', states: ['failed', 'sent', 'sent'], emails: 2 },
    { answer: 'unsure', states: ['unsure', 'unsure', 'unsure'], emails: 1 },
  ] as const)('sends its $answer email $emails times', async ({ answer, emails, states }) => {
    findTender.publish(earlierDeadline);
    model.willReply(deadlineReading);
    mailer.willAnswer(answer);

    for (const state of states) {
      await testApp.runTimer();
      await waitFor(async () => {
        expect(await readEmailStates()).toEqual([state]);
      });
      await waitHalfAnHour();
    }

    expect(mailer.emails).toHaveLength(emails);
  });

  it('shows a notice that it cannot read', async () => {
    findTender.publish({ ...earlierDeadline, tender: { tenderPeriod: undefined } });

    expect(await testApp.runTimer()).toMatchObject({ failures: 1 });

    expect((await visitor.readBid()).watch.newerNotice).toEqual({
      id: earlierDeadline.id,
      url: 'https://www.find-tender.service.gov.uk/Notice/119999-2026',
      publishedAt: '2026-12-30T10:00:00.000Z',
      isRead: false,
    });
    expect(model.questions).toEqual([]);
  });

  it('does not say that it checked when the site is down', async () => {
    findTender.goDown();

    expect(await testApp.runTimer()).toMatchObject({ checkedTenders: 0, failures: 1 });

    expect((await visitor.readBid()).watch.checkedAt).toBeNull();
  });

  it('saves a new notice once when the timer runs two times together', async () => {
    findTender.publish(earlierDeadline);
    model.willReply(deadlineReading, deadlineReading);

    await Promise.all([testApp.runTimer(), testApp.runTimer()]);

    expect((await visitor.readBid()).watch.newerNotice?.isRead).toBe(true);
    expect((await useNotice(earlierDeadline.id)).status).toBe(204);
    const lastDay = (await visitor.readBid()).rules.find(({ id }) => id === 'last-day');
    expect(lastDay?.version).toBe(2);
  });
});
