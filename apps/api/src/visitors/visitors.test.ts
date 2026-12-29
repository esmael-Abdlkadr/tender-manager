import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startTestApp, type TestApp } from '../testing/test-app.js';
import { readCookie, TestVisitor } from '../testing/test-visitor.js';

describe('POST /api/visitors', () => {
  let testApp: TestApp;

  beforeAll(async () => {
    testApp = await startTestApp();
  });

  afterAll(() => testApp.app.close());

  it('gives a new visitor a cookie that scripts cannot read', async () => {
    const response = await fetch(`${testApp.url}/api/visitors`, { method: 'POST' });

    expect(response.status).toBe(200);
    expect(response.headers.getSetCookie()).toEqual([
      expect.stringMatching(/^visitor=.+; Path=\/api; .*HttpOnly; SameSite=Lax$/),
    ]);
  });

  it('continues the same visit when the cookie comes back', async () => {
    const visitor = await TestVisitor.start(testApp.url);

    const response = await visitor.request('visitors', { method: 'POST' });

    expect(readCookie(response)).toBe(visitor.cookie);
  });

  it('refuses a cookie that was changed', async () => {
    const { cookie } = await TestVisitor.start(testApp.url);

    const response = await fetch(`${testApp.url}/api/uploads`, {
      headers: { cookie: cookie.replace('visitor=s%3A', 'visitor=s%3Aa') },
    });

    expect(response.status).toBe(401);
  });
});
