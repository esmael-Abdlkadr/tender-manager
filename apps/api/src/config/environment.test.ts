import { describe, expect, it } from 'vitest';
import { readEnvironment } from './environment.js';

const complete = {
  DATABASE_URL: 'postgres://tender_app:password@localhost:5432/tender',
  COOKIE_SECRET: 'c'.repeat(32),
  TIMER_SECRET: 't'.repeat(32),
};
const gmail = {
  GMAIL_CLIENT_ID: 'client',
  GMAIL_CLIENT_SECRET: 'secret',
  GMAIL_REFRESH_TOKEN: 'token',
  GMAIL_RECIPIENT: 'team@example.com',
};

describe('readEnvironment', () => {
  it('fills in the defaults', () => {
    expect(readEnvironment(complete)).toEqual({
      ...complete,
      NODE_ENV: 'development',
      PORT: 3000,
      AGENT_EVERY_MINUTES: 0,
      APP_URL: 'http://localhost:5480',
    });
  });

  it.each([
    ['', 0],
    ['30', 30],
  ])('reads the pause of the agent from %j', (AGENT_EVERY_MINUTES, minutes) => {
    expect(readEnvironment({ ...complete, AGENT_EVERY_MINUTES }).AGENT_EVERY_MINUTES).toBe(minutes);
  });

  it.each(['-5', 'often', '1441'])(
    'refuses %j as the pause of the agent',
    (AGENT_EVERY_MINUTES) => {
      expect(() => readEnvironment({ ...complete, AGENT_EVERY_MINUTES })).toThrow(
        /AGENT_EVERY_MINUTES/,
      );
    },
  );

  it('wants all values for Gmail or none', () => {
    const empty = { GEMINI_API_KEY: '', GMAIL_CLIENT_ID: '', GMAIL_RECIPIENT: '' };
    const read = () => readEnvironment({ ...complete, GMAIL_CLIENT_ID: 'client' });

    expect(readEnvironment({ ...complete, ...empty }).GMAIL_CLIENT_ID).toBeUndefined();
    expect(read).toThrow(/GMAIL_CLIENT_SECRET, GMAIL_REFRESH_TOKEN, GMAIL_RECIPIENT/);
  });

  it('wants both values for Google Calendar or none', () => {
    const read = () => readEnvironment({ ...complete, CALENDAR_ID: 'tenders' });

    expect(read).toThrow(/CALENDAR_REFRESH_TOKEN/);
  });

  it('wants the Google login of Gmail for Google Calendar', () => {
    const calendar = { CALENDAR_ID: 'tenders', CALENDAR_REFRESH_TOKEN: 'token' };

    expect(() => readEnvironment({ ...complete, ...calendar })).toThrow(/GMAIL_CLIENT_ID/);
    expect(readEnvironment({ ...complete, ...gmail, ...calendar })).toMatchObject(calendar);
  });

  it('names every variable that is wrong', () => {
    const read = () => readEnvironment({ ...complete, COOKIE_SECRET: 'short', DATABASE_URL: '' });

    expect(read).toThrow(/DATABASE_URL/);
    expect(read).toThrow(/COOKIE_SECRET/);
  });

  it('never repeats a secret in the error', () => {
    const read = () => readEnvironment({ ...complete, COOKIE_SECRET: 'my-secret' });

    expect(read).toThrow(/^(?!.*my-secret).*$/s);
  });
});
