import { uploadSchema } from '@tender/contract';
import { Client } from 'pg';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { startTestApp, type TestApp, timerSecret } from '../testing/test-app.js';
import { pdf, TestVisitor } from '../testing/test-visitor.js';

describe('POST /api/timer', () => {
  let testApp: TestApp;

  beforeAll(async () => {
    testApp = await startTestApp();
  });

  afterAll(() => testApp.app.close());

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
    await expire(old.id);

    const response = await runTimer({ authorization: `Bearer ${timerSecret}` });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ deletedUploads: 1 });
    expect((await visitor.listUploads()).map((upload) => upload.fileName)).toEqual(['new.pdf']);
  });
});

async function expire(uploadId: string): Promise<void> {
  const owner = new Client({ connectionString: inject('databaseUrls').owner });
  await owner.connect();
  await owner.query('update upload set expires_at = now() where id = $1', [uploadId]);
  await owner.end();
}
