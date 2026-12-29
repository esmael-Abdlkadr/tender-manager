import { beforeEach, describe, expect, it } from 'vitest';
import { FakeContractsFinder, pastContract } from '../testing/fake-contracts-finder.js';
import { comparePrice, describePastWinners } from './past-winners.js';
import { WinnersService } from './winners.service.js';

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
    contractsFinder = new FakeContractsFinder();
    winners = new WinnersService(contractsFinder);
  });

  it('counts only contracts that are really similar', async () => {
    contractsFinder.willFind(contracts);
    const found = await winners.find('GIS mapping');

    expect(found && describePastWinners(found)).toEqual([
      '5 similar contracts are public.',
      'Most wins: Esri (UK) Limited (2), Statmap (2), Astun Technology (1).',
      'The middle price was 80,000 GBP. Half of them were between 60,000 GBP and 100,000 GBP.',
      'In 3 contracts the winner was cheaper than the budget. The middle was 80% of the budget.',
    ]);
    expect(found && comparePrice(found, { kind: 'money', pence: 7_000_000 })).toBe(
      'Our price is 70,000 GBP. 2 of the 5 winners were cheaper.',
    );
  });

  it('looks for the exact words first and remembers the answer', async () => {
    contractsFinder.willFind(contracts);
    await winners.find('GIS "mapping"');
    await winners.find('gis mapping');
    expect(contractsFinder.searches).toEqual(['"gis mapping"']);
  });

  it('says nothing when there are too few contracts', async () => {
    contractsFinder.willFind(contracts.slice(0, 4));
    expect(await winners.find('GIS mapping')).toBeNull();
    expect(contractsFinder.searches).toEqual(['"gis mapping"', 'gis mapping']);
  });

  it('says nothing when the site is down, and asks again next time', async () => {
    contractsFinder.goDown();
    expect(await winners.find('GIS mapping')).toBeNull();
    contractsFinder.willFind(contracts);
    expect(await winners.find('GIS mapping')).toMatchObject({ count: 5 });
  });
});
