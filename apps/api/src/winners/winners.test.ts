import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeContractsFinder, pastContract } from '../testing/fake-contracts-finder.js';
import type { ReadContracts } from './contract-searches.queries.js';
import type { AwardedSearch } from './contracts-finder.js';
import { comparePrice, describePastWinners } from './past-winners.js';
import { describePeriod, listPublishedPeriods, toPeriod } from './period.js';
import { WinnersService } from './winners.service.js';

const lastYear = toPeriod('2025-01-01', '2025-12-31');

const contracts = [
  pastContract('GIS mapping system', 'Esri (UK) Limited', 40_000, 50_000),
  pastContract('Mapping and GIS support', 'ESRI UK LTD', 60_000, 80_000),
  pastContract('GIS mapping for roads', 'Astun Technology', 80_000, 100_000),
  pastContract('Mapping: new GIS', 'Statmap', 100_000, 100_000),
  pastContract('GIS mapping licences', 'Statmap Ltd', 900_000),
  pastContract('Aerial mapping', 'Another company', 5_000),
  pastContract('GIS mapping test', 'No real price', 1),
];

describe('the researcher', () => {
  let contractsFinder: FakeContractsFinder;
  let winners: WinnersService;

  beforeEach(() => {
    vi.useFakeTimers({ now: new Date('2026-12-30T09:00:00Z'), toFake: ['Date'] });
    contractsFinder = new FakeContractsFinder();
    winners = new WinnersService({ find: (search) => readOrMiss(contractsFinder, search) });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('counts only contracts that are really similar', async () => {
    contractsFinder.willFind(contracts);
    const found = await winners.find('GIS mapping');

    expect(found && describePastWinners(found)).toEqual([
      '5 similar contracts in the last 6 years.',
      'Most wins: Esri (UK) Limited (2), Statmap (2), Astun Technology (1).',
      'The middle price was 80,000 GBP. Half of them were between 60,000 GBP and 100,000 GBP.',
      'In 3 contracts the winner was cheaper than the budget. The middle was 80% of the budget.',
    ]);
    expect(found && comparePrice(found, { kind: 'money', pence: 7_000_000 })).toBe(
      'Our price is 70,000 GBP. 2 of the 5 winners were cheaper.',
    );
  });

  it('looks for the exact words first', async () => {
    contractsFinder.willFind(contracts);
    await winners.find('GIS "mapping"', lastYear);
    expect(contractsFinder.searches).toEqual(['"gis mapping"']);
  });

  it('compares no prices when there are too few contracts', async () => {
    contractsFinder.willFind(contracts.slice(0, 2));
    const found = await winners.find('GIS mapping', lastYear);

    expect(found && describePastWinners(found)).toEqual([
      '2 similar contracts in 2025.',
      'Most wins: Esri (UK) Limited (2).',
      'That is too few to compare prices.',
    ]);
    expect(contractsFinder.searches).toEqual(['"gis mapping"', 'gis mapping']);
  });

  it('counts only contracts of the time that the person asks for', async () => {
    const late = pastContract('GIS mapping', 'Esri', 50_000, 0, '2026-01-02');
    contractsFinder.willFind([...contracts, late]);
    expect(await winners.find('GIS mapping', lastYear)).toMatchObject({ count: 5, read: 8 });
    expect(await winners.find('GIS mapping')).toMatchObject({ count: 6 });
  });

  it('says it when the site has more results than it can read', async () => {
    contractsFinder.willFind(contracts, 9_000);
    const found = await winners.find('GIS mapping', lastYear);
    expect(found && describePastWinners(found)).toContain(
      'The public site has 9,007 results for these words. I read 7 of them.',
    );
  });

  it('says from which day the numbers are when they are old', async () => {
    contractsFinder.willFind(contracts);
    const found = await winners.find('GIS mapping', lastYear);
    const readAt = new Date('2026-12-27T09:00:00Z');
    expect(found && describePastWinners({ ...found, readAt })[0]).toBe(
      'The public site does not answer now. I read this on 27 December 2026.',
    );
  });

  it('splits a long time into searches of 3 years', () => {
    expect(listPublishedPeriods(toPeriod(null, null))).toEqual([
      { since: '2020-12-30', until: '2023-12-29' },
      { since: '2023-12-30', until: '2026-12-30' },
    ]);
    expect(listPublishedPeriods(lastYear)).toEqual([{ since: '2025-01-01', until: '2026-12-30' }]);
    expect(toPeriod('2010-01-01', null).since).toBe('2020-12-30');
    expect(describePeriod(toPeriod('2024-06-01', null))).toBe(
      'from 1 June 2024 to 30 December 2026',
    );
  });

  it('says nothing when the site is down, and asks again next time', async () => {
    contractsFinder.goDown();
    expect(await winners.find('GIS mapping')).toBeNull();
    contractsFinder.willFind(contracts);
    expect(await winners.find('GIS mapping')).toMatchObject({ count: 5 });
  });
});

function readOrMiss(
  contractsFinder: FakeContractsFinder,
  search: AwardedSearch,
): Promise<ReadContracts | null> {
  return contractsFinder
    .findAwarded(search)
    .then((found) => ({ ...found, readAt: new Date() }))
    .catch(() => null);
}
