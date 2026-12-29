import { uploadSchema } from '@tender/contract';
import { Client } from 'pg';
import { afterAll, beforeAll, describe, expect, inject, it, vi } from 'vitest';
import { FakeFindTender } from '../testing/fake-find-tender.js';
import { startTestApp, type TestApp, timerSecret } from '../testing/test-app.js';
import { createTestDatabase, type TestDatabase } from '../testing/test-database.js';
import { pdf, TestVisitor } from '../testing/test-visitor.js';

describe('POST /api/timer', () => {
  let database: TestDatabase;
  let findTender: FakeFindTender;
  let testApp: TestApp;

  beforeAll(async () => {
    database = await createTestDatabase(inject('databases').template);
    findTender = new FakeFindTender();
    testApp = await startTestApp({ databaseUrl: database.app, findTender });
  });

  afterAll(async () => {
    await testApp.app.close();
    await database.drop();
  });

  function runTimer(headers: Record<string, string>): Promise<Response> {
    return fetch(`${testApp.url}/api/timer`, { method: 'POST', headers });
  }

  it.each([{}, { authorization: 'Bearer wrong' }, { authorization: timerSecret }])(
    'refuses %j',
    async (headers) => {
      expect((await runTimer(headers)).status).toBe(401);
    },
  );

  it('deletes only the files that expired', async () => {
    const visitor = await TestVisitor.start(testApp.url);
    const old = uploadSchema.parse(await (await visitor.upload(pdf('old.pdf'))).json());
    await visitor.upload(pdf('new.pdf'));
    await expire(database.owner, old.id);

    const response = await runTimer({ authorization: `Bearer ${timerSecret}` });

    expect(response.status).toBe(202);
    await vi.waitFor(async () => {
      const uploads = await visitor.listUploads();
      expect(uploads.map(({ fileName }) => fileName)).toEqual(['new.pdf']);
    });
  });

  it('answers at once and does not start again while it works', async () => {
    const answer = Promise.withResolvers<unknown[]>();
    const readReleases = vi.spyOn(findTender, 'readReleases').mockReturnValue(answer.promise);
    const headers = { authorization: `Bearer ${timerSecret}` };

    await vi.waitFor(async () => {
      expect((await runTimer(headers)).status).toBe(202);
      expect(readReleases).toHaveBeenCalledOnce();
    });
    expect((await runTimer(headers)).status).toBe(202);
    answer.resolve([]);

    await vi.waitFor(async () => {
      expect((await runTimer(headers)).status).toBe(202);
      expect(readReleases).toHaveBeenCalledTimes(2);
    });
  });
});

async function expire(ownerUrl: string, uploadId: string): Promise<void> {
  const owner = new Client({ connectionString: ownerUrl });
  await owner.connect();
  await owner.query('update upload set expires_at = now() where id = $1', [uploadId]);
  await owner.end();
}
