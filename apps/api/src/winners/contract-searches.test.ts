import { afterEach, beforeEach, describe, expect, inject, it } from 'vitest';
import { FakeContractsFinder, pastContract } from '../testing/fake-contracts-finder.js';
import { startTestApp, type TestApp } from '../testing/test-app.js';
import { createTestDatabase, runIn, type TestDatabase } from '../testing/test-database.js';
import type { ReadContracts } from './contract-searches.queries.js';
import { ContractSearchesService } from './contract-searches.service.js';
import { addDays, readToday } from './period.js';

const search = { keyword: '"gis"', since: '2023-12-30' };
const contract = { ...pastContract('GIS', 'Esri', 50_000), end: new Date('2027-05-31T00:00:00Z') };

describe('the saved searches of public contracts', () => {
  let contractsFinder: FakeContractsFinder;
  let database: TestDatabase;
  let testApp: TestApp;
  let searches: ContractSearchesService;

  beforeEach(async () => {
    database = await createTestDatabase(inject('databases').template);
    contractsFinder = new FakeContractsFinder();
    contractsFinder.willFind([contract]);
    testApp = await startTestApp({ contractsFinder, databaseUrl: database.app });
    searches = testApp.app.get(ContractSearchesService);
  });

  afterEach(async () => {
    await testApp.app.close();
    await database.drop();
  });

  const makeOlder = (days: number) =>
    runIn(
      database.owner,
      `update contract_search set read_at = read_at - interval '${days} days', until = until - ${days}`,
    );

  it('asks the public site one time a day', async () => {
    const first = await searches.find(search);
    expect(first).toMatchObject({ contracts: [contract], total: 1 });
    expect(await searches.find(search)).toEqual(first);
    expect(await searches.find({ ...search, since: '2023-12-31' })).toEqual(first);
    expect(contractsFinder.searches).toHaveLength(1);

    await searches.find({ ...search, keyword: 'gis' });
    await searches.find({ ...search, maximumPounds: 500_000 });
    await searches.find({ ...search, since: '2020-12-30', until: '2023-12-29' });
    expect(contractsFinder.searches).toHaveLength(4);
  });

  it('uses the last result when the site is down', async () => {
    const first = await searches.find(search);
    await makeOlder(3);
    contractsFinder.goDown();
    expect(await searches.find(search)).toEqual({ ...first, readAt: threeDaysBefore(first) });

    contractsFinder.willFind([]);
    expect(await searches.find(search)).toMatchObject({ contracts: [], total: 0 });
    contractsFinder.goDown();
    expect(await searches.find(search)).toMatchObject({ contracts: [], total: 0 });
  });

  it('uses no result that is older than two weeks', async () => {
    await searches.find(search);
    await makeOlder(15);
    contractsFinder.goDown();
    expect(await searches.find(search)).toBeNull();
  });

  it('does not use the result of a shorter time', async () => {
    await searches.find({ ...search, since: addDays(readToday(), -30) });
    contractsFinder.goDown();
    expect(await searches.find({ ...search, since: addDays(readToday(), -31) })).toBeNull();
  });
});

function threeDaysBefore(read: ReadContracts | null): Date {
  return new Date((read?.readAt.getTime() ?? 0) - 3 * 24 * 3_600_000);
}
