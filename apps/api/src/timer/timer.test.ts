import { uploadSchema } from '@tender/contract';
import { afterAll, beforeAll, describe, expect, inject, it, vi } from 'vitest';
import { Database } from '../db/database.js';
import { findLastRun } from '../scout/scout.queries.js';
import { FakeFindTender } from '../testing/fake-find-tender.js';
import { startTestApp, type TestApp, timerSecret } from '../testing/test-app.js';
import { createTestDatabase, runIn, type TestDatabase } from '../testing/test-database.js';
import { pdf, TestVisitor } from '../testing/test-visitor.js';
import { waitFor } from '../testing/wait-for.js';
import { TimerService } from './timer.service.js';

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
    await runIn(database.owner, 'update upload set expires_at = now() where id = $1', [old.id]);

    const response = await runTimer({ authorization: `Bearer ${timerSecret}` });

    expect(response.status).toBe(202);
    await waitFor(async () => {
      const uploads = await visitor.listUploads();
      expect(uploads.map(({ fileName }) => fileName)).toEqual(['new.pdf']);
    });
  });

  it('answers at once and does not start again while it works', async () => {
    const answer = Promise.withResolvers<unknown[]>();
    const readReleases = vi.spyOn(findTender, 'readReleases').mockReturnValue(answer.promise);
    const headers = { authorization: `Bearer ${timerSecret}` };

    await waitFor(async () => {
      expect((await runTimer(headers)).status).toBe(202);
      expect(readReleases).toHaveBeenCalledOnce();
    });
    expect((await runTimer(headers)).status).toBe(202);
    answer.resolve([]);

    await waitFor(async () => {
      expect((await runTimer(headers)).status).toBe(202);
      expect(readReleases).toHaveBeenCalledTimes(2);
    });
  });
});

describe('an agent that starts itself', () => {
  let database: TestDatabase;
  let testApp: TestApp;
  const findTender = new FakeFindTender();
  const readReleases = vi.spyOn(findTender, 'readReleases');

  beforeAll(async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    database = await createTestDatabase(inject('databases').template);
    testApp = await startTestApp({ agentEveryMinutes: 30, databaseUrl: database.app, findTender });
  });

  afterAll(async () => {
    vi.useRealTimers();
    await testApp.app.close();
    await database.drop();
  });

  it('starts with the server and again when the last run is old', async () => {
    await waitFor(async () => {
      expect(await testApp.app.get(Database).asSystem(findLastRun)).not.toBeNull();
    });
    expect(readReleases).toHaveBeenCalledTimes(1);
    await runIn(database.owner, "update scout_run set finished_at = now() - interval '30 minutes'");

    await waitFor(() => {
      vi.advanceTimersByTime(30 * 60_000);
      expect(readReleases).toHaveBeenCalledTimes(2);
    });
  });

  it('waits when somebody else started it a moment ago', async () => {
    const timer = testApp.app.get(TimerService);
    await timer.run();
    const start = vi.spyOn(timer, 'start');

    await timer.startWhenDue();

    expect(start).not.toHaveBeenCalled();
  });
});
