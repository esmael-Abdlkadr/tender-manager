import type { EndingContract, GreetingChoice, Morning } from '@tender/contract';
import { afterEach, beforeEach, describe, expect, inject, it } from 'vitest';
import type { Question, Reply } from '../ai/language-model.js';
import { endingContract, FakeContractsFinder } from '../testing/fake-contracts-finder.js';
import { FakeFindTender } from '../testing/fake-find-tender.js';
import { FakeMailer } from '../testing/fake-mailer.js';
import { answered, FakeModel } from '../testing/fake-model.js';
import { gisTenderId, readGisRelease } from '../testing/gis-tender.js';
import { startTestApp, type TestApp } from '../testing/test-app.js';
import { createTestDatabase, type TestDatabase } from '../testing/test-database.js';
import { TestVisitor } from '../testing/test-visitor.js';

const inDays = (days: number) => new Date(Date.now() + days * 24 * 3_600_000).toISOString();
const dayIn = (days: number) => inDays(days).slice(0, 10);

const words = answered({ words: ['GIS', 'website'] });

function chooseAllBut(refusedTitle = ''): (question: Question) => Reply {
  return ({ input }) => {
    const { tenders } = JSON.parse(input) as { tenders: { id: string; title: string }[] };
    return answered({
      choices: tenders.map(({ id, title }) => ({
        tenderId: id,
        isOurWork: title !== refusedTitle,
        reason: 'It is a website.',
        kind: 'website',
      })),
    });
  };
}

describe('the contracts of other companies that end soon', () => {
  let contractsFinder: FakeContractsFinder;
  let database: TestDatabase;
  let findTender: FakeFindTender;
  let mailer: FakeMailer;
  let model: FakeModel;
  let testApp: TestApp;
  let visitor: TestVisitor;

  beforeEach(async () => {
    database = await createTestDatabase(inject('databases').template);
    contractsFinder = new FakeContractsFinder();
    findTender = new FakeFindTender();
    mailer = new FakeMailer();
    model = new FakeModel();
    testApp = await startTestApp({
      contractsFinder,
      databaseUrl: database.app,
      findTender,
      mailer,
      quickModels: [model],
    });
    visitor = await TestVisitor.start(testApp.url);
    contractsFinder.willFind([
      { ...endingContract('Council website', 'Leeds Council', dayIn(180)), awardedValue: 90_000 },
      endingContract('Website licences', 'York Council', dayIn(190)),
      endingContract('GIS system', 'Oxford City Council', dayIn(200)),
    ]);
  });

  afterEach(async () => {
    await testApp.app.close();
    await database.drop();
  });

  function greet(choice: Partial<GreetingChoice>, by = visitor): Promise<Response> {
    return by.sendJson('POST', 'ending-contracts/greetings', {
      accepted: [],
      refused: [],
      ...choice,
    });
  }

  async function workAndFind(): Promise<EndingContract[]> {
    model.willReply(words, chooseAllBut('Website licences'));
    return readOffers(await visitor.work());
  }

  it('are found in the night, without the work that is not ours', async () => {
    model.willReply(words, chooseAllBut('Website licences'));
    const morning = await visitor.work();

    expect(contractsFinder.searches).toEqual(['"gis"', '"website"']);
    expect(morning.shift?.steps.at(-1)).toMatchObject({
      agent: 'researcher',
      words: '2 contracts for our kind of work will end soon',
    });
    expect(readOffers(morning)).toMatchObject([
      { buyer: 'Leeds Council', title: 'Council website', holder: 'The old supplier' },
      { buyer: 'Oxford City Council', title: 'GIS system' },
    ]);
    expect(morning.watchedContracts).toEqual([]);
  });

  it('get one email for each buyer after a yes, and nothing after a no', async () => {
    const [leeds, oxford] = await workAndFind();
    mailer.willAnswer();
    const choice = { accepted: [leeds?.id ?? ''], refused: [oxford?.id ?? ''] };
    expect((await greet(choice)).status).toBe(204);

    await expect
      .poll(async () => (await visitor.readMorning()).watchedContracts)
      .toMatchObject([{ buyer: 'Leeds Council', isPosted: false, email: { state: 'sent' } }]);
    expect(mailer.emails.map(({ subject }) => subject)).toEqual([
      expect.stringMatching(/^Your contract “Council website” ends on /),
    ]);
    expect(readOffers(await visitor.readMorning())).toEqual([]);
    expect((await greet(choice)).status).toBe(409);
  });

  it('are not offered again after a no', async () => {
    const offers = await workAndFind();
    await greet({ refused: offers.map(({ id }) => id) });
    model.willReply(chooseAllBut('Website licences'));
    const morning = await visitor.work();

    expect(readOffers(morning)).toEqual([]);
    expect(morning.shift?.steps.at(-1)?.detail).toBe('I found no new one that fits us.');
  });

  it('belong to one person', async () => {
    const [leeds] = await workAndFind();
    const stranger = await TestVisitor.start(testApp.url);
    expect((await greet({ accepted: [leeds?.id ?? ''] }, stranger)).status).toBe(409);
    expect((await greet({})).status).toBe(400);
  });

  it('say when the buyer posts the new tender', async () => {
    const offers = await workAndFind();
    await greet({ accepted: offers.map(({ id }) => id) });

    const release = await readGisRelease(inDays(30));
    findTender.publishReleases(release);
    findTender.publishRecord(gisTenderId, release);
    await testApp.runTimer();
    model.willReply();
    const { shift, watchedContracts } = await visitor.work();

    expect(shift?.steps[0]).toMatchObject({
      agent: 'finder',
      words:
        'The job that we waited for is open now: Corporate Geographic Information System (GIS)',
    });
    expect(watchedContracts.map(({ buyer, isPosted }) => [buyer, isPosted])).toEqual([
      ['Leeds Council', false],
      ['Oxford City Council', true],
    ]);
    model.willReply();
    expect((await visitor.work()).shift?.steps[0]?.words).toBe('I looked at 1 open tender');
  });

  it('are not offered when the new tender is already open', async () => {
    const release = await readGisRelease(inDays(30));
    findTender.publishReleases(release);
    findTender.publishRecord(gisTenderId, release);
    await testApp.runTimer();

    model.willReply({ kind: 'unavailable' }, words, chooseAllBut('Website licences'));
    expect(readOffers(await visitor.work()).map(({ buyer }) => buyer)).toEqual(['Leeds Council']);
  });

  it('answer an order', async () => {
    model.willReply(
      answered({ move: { tool: 'findEnding', words: 'Website' } }),
      chooseAllBut('Website licences'),
      answered({
        move: { tool: 'answer', words: 'Leeds Council may need a new contract.', actions: [] },
      }),
    );
    const morning = await visitor.order('Which websites can we get before they are posted?');

    expect(morning.shift?.answer).toBe('Leeds Council may need a new contract.');
    expect(morning.shift?.steps[0]?.words).toBe('Which contracts for “website” end soon?');
    expect(model.questions.at(-1)?.input).toContain('We did not write to this buyer yet.');
    expect(readOffers(morning).map(({ buyer }) => buyer)).toEqual(['Leeds Council']);
  });

  it('that an order finds come before the ones of the night', async () => {
    await workAndFind();
    contractsFinder.willFind([endingContract('Map system', 'Hull City Council', dayIn(300))]);
    model.willReply(
      answered({ move: { tool: 'findEnding', words: 'Map' } }),
      chooseAllBut(),
      answered({ move: { tool: 'answer', words: 'We found one in Hull.', actions: [] } }),
    );
    const morning = await visitor.order('Which map contracts end soon?');

    expect(readOffers(morning).map(({ buyer }) => buyer)).toEqual([
      'Hull City Council',
      'Leeds Council',
      'Oxford City Council',
    ]);
  });

  it('can miss without an error when the public site is down', async () => {
    contractsFinder.goDown();
    model.willReply(words);
    const { shift } = await visitor.work();
    expect(shift?.state).toBe('done');
    expect(shift?.steps.at(-1)?.words).toBe('I could not look for contracts that end soon');
  });

  it('says that nobody knows it when the public site is down', async () => {
    contractsFinder.goDown();
    model.willReply(
      answered({ move: { tool: 'findEnding', words: 'map' } }),
      answered({ move: { tool: 'answer', words: 'The site did not answer.', actions: [] } }),
    );
    const { shift } = await visitor.order('Which map contracts end soon?');

    const problem =
      'The public site did not answer. So nobody knows now if there are such contracts. The person can ask again later.';
    expect(shift?.steps.find(({ agent }) => agent === 'researcher')?.detail).toBe(problem);
    expect(model.questions.at(-1)?.input).toContain(problem);
    expect(model.questions.at(-1)?.input).not.toContain('I found no such contract');
  });

  it('are gone when the person starts the demo again', async () => {
    await workAndFind();
    expect((await visitor.replay()).status).toBe(204);
    expect(readOffers(await visitor.readMorning())).toEqual([]);
  });
});

function readOffers({ decisions }: Morning): EndingContract[] {
  return decisions.flatMap((decision) => (decision.kind === 'greet' ? decision.contracts : []));
}
