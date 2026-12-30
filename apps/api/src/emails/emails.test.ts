import type { ActivityEntry, Bid } from '@tender/contract';
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { Database } from '../db/database.js';
import { email as emailTable } from '../db/schema.js';
import { FakeMailer } from '../testing/fake-mailer.js';
import { startTestApp, type TestApp } from '../testing/test-app.js';
import { TestVisitor } from '../testing/test-visitor.js';
import { waitFor } from '../testing/wait-for.js';

type EmailEntry = Extract<ActivityEntry, { kind: 'email' }>;

function pounds(version: number, amount: number) {
  return { version, value: { kind: 'money', pence: amount * 100 } };
}

describe('an email about a broken promise', () => {
  const mailer = new FakeMailer();
  let testApp: TestApp;
  let visitor: TestVisitor;

  beforeAll(async () => {
    testApp = await startTestApp({ mailer });
  });

  beforeEach(async () => {
    mailer.willAnswer();
    visitor = await TestVisitor.start(testApp.url);
  });

  afterAll(() => testApp.app.close());

  function changeSales(version: number, amount: number): Promise<Response> {
    return visitor.sendJson('PUT', 'facts/yearly-sales', pounds(version, amount));
  }

  async function readEmails(count: number): Promise<EmailEntry[]> {
    return waitFor(async () => {
      const emails = (await visitor.readActivity()).filter((entry) => entry.kind === 'email');
      expect(emails).toHaveLength(count);
      expect(emails.map(({ state }) => state)).not.toContain('waiting');
      expect(emails.map(({ state }) => state)).not.toContain('sending');
      return emails;
    });
  }

  function sendAgain({ id }: Pick<EmailEntry, 'id'>, from = visitor): Promise<Response> {
    return from.request(`emails/${id}/send`, { method: 'POST' });
  }

  it('says nothing about a question that nobody answered yet', async () => {
    const salesWithoutSavedDraft = 1_300_000;
    expect((await changeSales(1, salesWithoutSavedDraft)).status).toBe(200);
    expect((await visitor.writeFirstDraft()).status).toBe(202);

    expect((await changeSales(2, 900_000)).status).toBe(200);

    expect(await readEmails(0)).toEqual([]);
  });

  it('says what changed, what is broken and why', async () => {
    await changeSales(1, 900_000);

    const [email] = await readEmails(1);
    expect(email).toMatchObject({
      state: 'sent',
      subject: '1 promise broken: Finance system, The First Federation Trust',
    });
    expect(email?.body).toContain('- Our yearly sales: 1,200,000 GBP → 900,000 GBP');
    expect(email?.body).toContain(
      '- Our price is 230,000 GBP. Broken: Our yearly sales must be at least 5 × 230,000 GBP.',
    );
    expect(email?.body).toContain('Open the bid: https://tender.test/bid');
    expect(mailer.emails).toEqual([{ subject: email?.subject, body: email?.body }]);
    expect((await visitor.readActivity()).map(({ kind }) => kind)).toEqual([
      'email',
      'fact',
      'notice',
    ]);
  });

  it('is not sent for a change that breaks nothing', async () => {
    await changeSales(1, 1_300_000);

    expect(await readEmails(0)).toEqual([]);
    expect(mailer.emails).toEqual([]);
  });

  it('is not sent again while the promise stays broken', async () => {
    await changeSales(1, 900_000);
    await changeSales(2, 800_000);

    await readEmails(1);
    expect(mailer.emails).toHaveLength(1);
  });

  it('comes when the change of the buyer is replayed', async () => {
    await visitor.replay();

    const [email] = await readEmails(1);
    expect(email?.subject).toBe('3 promises to check: Finance system, The First Federation Trust');
    expect(email?.body).toContain('- Quality and price: 55/45 → 60/40');
    expect(email?.body).toContain('Still safe: 5 other promises.');
  });

  it('is sent again only when a person asks for it', async () => {
    mailer.willAnswer('unsure', 'sent');
    await changeSales(1, 900_000);
    const [unsure] = await readEmails(1);
    expect(unsure?.state).toBe('unsure');

    await visitor.sendJson('PUT', 'facts/price', pounds(1, 225_000));
    expect(mailer.emails).toHaveLength(1);

    const answers = await Promise.all([1, 2, 3].map(() => sendAgain({ id: unsure?.id ?? '' })));
    expect(answers.map(({ status }) => status).toSorted()).toEqual([202, 409, 409]);
    const [sent] = await readEmails(1);
    expect(sent?.state).toBe('sent');
    expect(mailer.emails).toHaveLength(2);
    expect((await sendAgain({ id: unsure?.id ?? '' })).status).toBe(409);
  });

  it('asks the person after a crash in the middle', async () => {
    await changeSales(1, 900_000);
    await readEmails(1);
    await testApp.app
      .get(Database)
      .asVisitor(visitor.id, (tx) =>
        tx.update(emailTable).set({ state: 'sending', touchedAt: sql`now() - interval '1 hour'` }),
      );

    await visitor.sendJson('PUT', 'facts/price', pounds(1, 225_000));

    const [email] = await readEmails(1);
    expect(email?.state).toBe('unsure');
    expect(mailer.emails).toHaveLength(1);
    expect((await sendAgain({ id: email?.id ?? '' })).status).toBe(202);
    await readEmails(1);
    expect(mailer.emails).toHaveLength(2);
  });

  it('has a limit for one visitor, also after a replay', async () => {
    for (let count = 1; count <= 11; count += 1) {
      await visitor.replay();
      const [email] = await readEmails(1);
      expect(email?.state).toBe(count <= 10 ? 'sent' : 'limitReached');
    }
    expect(mailer.emails).toHaveLength(10);
  });

  it('belongs to one visitor', async () => {
    mailer.willAnswer('failed');
    await changeSales(1, 900_000);
    const [email] = await readEmails(1);
    const other = await TestVisitor.start(testApp.url);

    expect((await sendAgain({ id: email?.id ?? '' }, other)).status).toBe(409);
    expect((await other.request(`bids/${visitor.bidId}/activity`)).status).toBe(404);
    expect(mailer.emails).toHaveLength(1);
  });
});

describe('without a mailer', () => {
  it('says that the email is not connected', async () => {
    const { app, url } = await startTestApp();
    const visitor = await TestVisitor.start(url);

    await visitor.replay();

    await waitFor(async () => {
      expect(await visitor.readActivity()).toContainEqual(
        expect.objectContaining({ kind: 'email', state: 'notConnected' }),
      );
    });
    await app.close();
  });
});

describe('the activity of a bid', () => {
  it('shows every step with the values of its time', async () => {
    const { app, url } = await startTestApp();
    const visitor = await TestVisitor.start(url);
    expect((await visitor.readActivity()).map(({ kind }) => kind)).toEqual(['notice']);

    const first = await visitor.readBid();
    await visitor.approve(first, findPrice(first));
    await visitor.checkFile(first, 'Only the marks.');
    await visitor.sendJson('PUT', 'facts/price', pounds(1, 215_000));

    const activity = await visitor.readActivity();
    expect(activity.map(({ kind }) => kind)).toEqual(['fact', 'file', 'approval', 'notice']);
    expect(activity).toMatchObject([
      { title: 'Our price', before: '230,000 GBP', after: '215,000 GBP' },
      { note: 'Only the marks.' },
      { promise: 'Our price is 230,000 GBP', sentence: 'Our price is 230,000 GBP.' },
      { changedRules: ['Finance check', 'Quality and price', 'Software functions'] },
    ]);
    await app.close();
  });
});

function findPrice({ promises }: Bid) {
  const promise = promises.find(({ id }) => id === 'price');
  if (!promise) {
    throw new Error('The bid has no price');
  }
  return promise;
}
