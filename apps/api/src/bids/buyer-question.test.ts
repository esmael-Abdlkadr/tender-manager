import type { ActivityEntry } from '@tender/contract';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeMailer } from '../testing/fake-mailer.js';
import { startTestApp, type TestApp } from '../testing/test-app.js';
import { TestVisitor } from '../testing/test-visitor.js';
import { waitFor } from '../testing/wait-for.js';

describe('a question to the buyer', () => {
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

  afterEach(() => {
    vi.useRealTimers();
  });

  afterAll(() => testApp.app.close());

  async function readEmails(from = visitor): Promise<ActivityEntry[]> {
    return (await from.readActivity()).filter(({ kind }) => kind === 'email');
  }

  it('is written by the agent and not sent before a person approves it', async () => {
    const { buyerQuestion } = await visitor.readBid();

    expect(buyerQuestion).toMatchObject({ askedAt: null, lastDay: '2027-01-08T12:00:00.000Z' });
    expect(buyerQuestion?.text).toContain('“An updated version of Document 1');
    expect(mailer.emails).toEqual([]);
    expect(await readEmails()).toEqual([]);
  });

  it('sends the words of the person one time', async () => {
    const bid = await visitor.readBid();

    const answers = await Promise.all([
      visitor.askBuyer(bid, 'What is new in Document 1?'),
      visitor.askBuyer(bid, 'What is new in Document 1?'),
    ]);

    expect(answers.map(({ status }) => status).toSorted()).toEqual([202, 409]);
    await waitFor(async () => {
      expect(await readEmails()).toMatchObject([
        { recipient: 'buyer', body: 'What is new in Document 1?', state: 'sent' },
      ]);
    });
    expect(mailer.emails).toEqual([
      {
        subject: 'Question about Finance system, notice 118818-2026',
        body: 'What is new in Document 1?',
      },
    ]);
    const { buyerQuestion } = await visitor.readBid();
    expect(buyerQuestion?.text).toBe('What is new in Document 1?');
    expect(buyerQuestion?.askedAt).not.toBeNull();
  });

  it('does not make the bid ready', async () => {
    const bid = await visitor.readBid();

    await visitor.askBuyer(bid, 'What is new?');

    expect((await visitor.readBid()).readiness).toEqual(bid.readiness);
  });

  it('refuses an empty text, an old notice and the bid of another visitor', async () => {
    const bid = await visitor.readBid();
    const oldNotice = { ...bid, notice: { ...bid.notice, id: '117000-2026' } };
    const stranger = await TestVisitor.start(testApp.url);

    expect((await visitor.askBuyer(bid, ' ')).status).toBe(400);
    expect((await visitor.askBuyer(oldNotice, 'What is new?')).status).toBe(409);
    expect((await stranger.askBuyer(bid, 'What is new?')).status).toBe(404);
    expect(await readEmails()).toEqual([]);
  });

  it('is too late after the last day for questions', async () => {
    const bid = await visitor.readBid();
    vi.useFakeTimers({ now: new Date('2027-01-08T12:00:01Z'), toFake: ['Date'] });

    expect((await visitor.askBuyer(bid, 'What is new?')).status).toBe(409);
  });

  it('can be asked again after the demo starts again', async () => {
    await visitor.askBuyer(await visitor.readBid(), 'What is new?');
    await visitor.replay();

    const bid = await visitor.readBid();

    expect(bid.buyerQuestion?.askedAt).toBeNull();
    expect((await visitor.askBuyer(bid, 'What is new?')).status).toBe(202);
  });
});
