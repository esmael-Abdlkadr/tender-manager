import { describe, expect, it } from 'vitest';
import { readEnvironment } from './environment.js';

const complete = {
  DATABASE_URL: 'postgres://tender_app:password@localhost:5432/tender',
  COOKIE_SECRET: 'c'.repeat(32),
  TIMER_SECRET: 't'.repeat(32),
};

describe('readEnvironment', () => {
  it('fills in the defaults', () => {
    expect(readEnvironment(complete)).toEqual({
      ...complete,
      NODE_ENV: 'development',
      PORT: 3000,
    });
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
