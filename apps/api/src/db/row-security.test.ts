import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { startTestApp, type TestApp } from '../testing/test-app.js';
import { visitorIdSchema } from '../visitors/visitor-id.js';
import { insertVisitor } from '../visitors/visitors.queries.js';
import { Database } from './database.js';
import { approval, upload, visitor } from './schema.js';

const newVisitorId = () => visitorIdSchema.parse(randomUUID());

describe('row security', () => {
  let testApp: TestApp;
  let database: Database;
  const alice = newVisitorId();
  const bob = newVisitorId();

  beforeAll(async () => {
    testApp = await startTestApp();
    database = testApp.app.get(Database);
    await database.asVisitor(alice, (tx) => insertVisitor(tx, alice));
    await database.asVisitor(bob, (tx) => insertVisitor(tx, bob));
  });

  afterAll(() => testApp.app.close());

  it('hides other visitors from a query without a filter', async () => {
    const rows = await database.asVisitor(alice, (tx) => tx.select().from(visitor));

    expect(rows.map((row) => row.id)).toEqual([alice]);
  });

  it('shows nothing when no visitor is set', async () => {
    expect(await database.asSystem((tx) => tx.select().from(visitor))).toEqual([]);
  });

  it('refuses to write for another visitor', async () => {
    const write = database.asVisitor(alice, (tx) =>
      tx.insert(upload).values({ visitorId: bob, fileName: 'a.pdf', content: Buffer.from('a') }),
    );

    await expect(write).rejects.toThrow('row-level security');
  });

  it('keeps private values out of a failed query', async () => {
    const write = database.asVisitor(alice, (tx) =>
      tx.insert(upload).values({
        visitorId: bob,
        fileName: 'private-name.pdf',
        content: Buffer.from('private content'),
      }),
    );

    const error: unknown = await write.catch((reason: unknown) => reason);
    expect(String(error)).not.toContain('private');
  });

  it('never lets the app change an old approval', async () => {
    const change = database.asVisitor(alice, (tx) => tx.update(approval).set({ sentence: 'New' }));

    await expect(change).rejects.toThrow('permission denied');
  });

  it('stops the app when the database user can skip it', async () => {
    await expect(startTestApp({ databaseUrl: inject('databaseUrls').owner })).rejects.toThrow(
      /Row security is not active for: .*visitor/,
    );
  });

  it('stops the app when the migrations did not run', async () => {
    await expect(startTestApp({ databaseUrl: inject('databaseUrls').empty })).rejects.toThrow(
      'Run the migrations first',
    );
  });
});
