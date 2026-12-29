import type { BidDate } from '@tender/contract';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GoogleCalendar } from './google-calendar.js';

const settings = {
  appUrl: 'https://tender.test',
  calendarId: 'tenders@group.calendar.google.com',
  clientId: 'client',
  clientSecret: 'secret',
  refreshToken: 'refresh',
};

const offer: BidDate = {
  id: 'a1b2c3',
  bidId: '3f0c5f7e-6f0b-4d6f-9d53-0a4c3b1f2e11',
  kind: 'offer',
  tender: 'Finance system',
  at: '2027-01-22T12:00:00.000Z',
};
const start: BidDate = { ...offer, id: 'd4e5f6', kind: 'start', at: '2027-04-20T23:00:00.000Z' };

const eventsPath = '/calendar/v3/calendars/tenders%40group.calendar.google.com/events';

function googleAnswers(...statuses: number[]) {
  const calls: { method: string; path: string; body: unknown }[] = [];
  vi.stubGlobal('fetch', (url: string, { body, method = 'GET' }: RequestInit) => {
    if (url.includes('oauth2')) {
      return Promise.resolve(Response.json({ access_token: 'token' }));
    }
    calls.push({
      method,
      path: new URL(url).pathname,
      body: typeof body === 'string' ? JSON.parse(body) : null,
    });
    const status = statuses.shift() ?? 200;
    return Promise.resolve(new Response(status === 204 ? null : '{}', { status }));
  });
  return calls;
}

describe('GoogleCalendar', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('changes a date that is already there', async () => {
    const calls = googleAnswers();

    expect(await new GoogleCalendar(settings).change({ save: [offer], remove: [] })).toBe(true);
    expect(calls).toMatchObject([
      {
        method: 'PUT',
        path: `${eventsPath}/a1b2c3`,
        body: {
          summary: 'Send the offer: Finance system',
          start: { dateTime: '2027-01-22T11:30:00.000Z' },
          end: { dateTime: '2027-01-22T12:00:00.000Z' },
        },
      },
    ]);
  });

  it('adds a date that is new', async () => {
    const calls = googleAnswers(404, 200);

    expect(await new GoogleCalendar(settings).change({ save: [start], remove: [] })).toBe(true);
    expect(calls.map(({ method, path }) => `${method} ${path}`)).toEqual([
      `PUT ${eventsPath}/d4e5f6`,
      `POST ${eventsPath}`,
    ]);
    expect(calls.at(-1)?.body).toMatchObject({
      id: 'd4e5f6',
      start: { date: '2027-04-21' },
      end: { date: '2027-04-22' },
    });
  });

  it('removes a date, also when it is gone already', async () => {
    const calls = googleAnswers(204, 410);

    expect(await new GoogleCalendar(settings).change({ save: [], remove: ['a1', 'b2'] })).toBe(
      true,
    );
    expect(calls.map(({ method }) => method)).toEqual(['DELETE', 'DELETE']);
  });

  it('says no when Google refuses', async () => {
    googleAnswers(403);

    expect(await new GoogleCalendar(settings).change({ save: [offer], remove: [] })).toBe(false);
  });
});
