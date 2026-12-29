import { instant } from '@tender/engine';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { FakeCalendar } from '../testing/fake-calendar.js';
import { startTestApp, type TestApp } from '../testing/test-app.js';
import { TestVisitor } from '../testing/test-visitor.js';

const questions = /^questions .* 2027-01-08T12:00:00\.000Z$/;
const offer = /^offer .* 2027-01-22T12:00:00\.000Z$/;
const start = /^start .* 2027-04-01T00:00:00\.000Z$|^start .* 2027-03-31T23:00:00\.000Z$/;

describe('the dates of the bids', () => {
  let calendar: FakeCalendar;
  let testApp: TestApp;

  beforeAll(async () => {
    calendar = new FakeCalendar();
    testApp = await startTestApp({ calendar });
  });

  afterAll(() => testApp.app.close());

  it('go to the calendar when the agent works, and leave it when the bid stops', async () => {
    const visitor = await TestVisitor.start(testApp.url);
    const { dates, hasCalendar, shift } = await visitor.work();

    expect(hasCalendar).toBe(true);
    expect(dates.map(({ kind }) => kind)).toEqual(['questions', 'offer', 'start']);
    expect(calendar.listTitles()).toEqual([
      expect.stringMatching(questions),
      expect.stringMatching(offer),
      expect.stringMatching(start),
    ]);
    expect(shift?.steps.map(({ words }) => words)).toContain(
      'I put 3 dates in your Google Calendar',
    );

    await visitor.changeFact('team-free-from', instant('2027-06-01T00:00:00Z'));
    await visitor.request(`bids/${visitor.bidId}/stop`, { method: 'POST' });
    await expect.poll(() => calendar.listTitles()).toEqual([]);
    expect((await visitor.readMorning()).dates).toEqual([]);

    await visitor.replay();
    await expect.poll(() => calendar.listTitles()).toHaveLength(3);
  });

  it('are in the calendar only once when two people bid for the same tender', async () => {
    const first = await TestVisitor.start(testApp.url);
    const second = await TestVisitor.start(testApp.url);
    await first.work();
    await second.work();

    expect(calendar.listTitles()).toHaveLength(3);
  });

  it('come as a file for every calendar', async () => {
    const visitor = await TestVisitor.start(testApp.url);
    const response = await visitor.request('dates/file');

    expect(response.headers.get('content-disposition')).toBe(
      'attachment; filename="Tender dates.ics"',
    );
    expect(response.headers.get('content-type')).toContain('text/calendar');
    expect((await response.text()).match(/BEGIN:VEVENT/g)).toHaveLength(3);
  });

  it('never stop the work when Google is down', async () => {
    const brokenCalendar = new FakeCalendar();
    brokenCalendar.goDown();
    const { app, url } = await startTestApp({ calendar: brokenCalendar });
    const visitor = await TestVisitor.start(url);
    const { shift } = await visitor.work();
    await app.close();

    expect(shift?.state).toBe('done');
    expect(shift?.steps.map(({ words }) => words).join()).not.toContain('Google Calendar');
  });
});
