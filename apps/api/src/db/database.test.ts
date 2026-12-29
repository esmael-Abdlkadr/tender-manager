import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startTestApp, type TestApp } from '../testing/test-app.js';
import { Database } from './database.js';

describe('Database', () => {
  let testApp: TestApp;

  beforeAll(async () => {
    testApp = await startTestApp();
  });

  afterAll(() => testApp.app.close());

  it('removes the values from the error of a failed query', async () => {
    const secret = JSON.stringify({ text: 'our lowest price\0' });

    const error: unknown = await testApp.app
      .get(Database)
      .asSystem((tx) => tx.execute(sql`select ${secret}::jsonb`))
      .catch((failure: unknown) => failure);

    expect(error).toMatchObject({ code: '22P05' });
    expect(JSON.stringify(error, Object.getOwnPropertyNames(error))).not.toContain('lowest');
  });
});
