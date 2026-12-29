import { randomUUID } from 'node:crypto';
import type {
  AwardedContracts,
  AwardedSearch,
  ContractsFinder,
  PastContract,
} from '../winners/contracts-finder.js';
import { addYears, readToday } from '../winners/period.js';

export class FakeContractsFinder implements Pick<ContractsFinder, 'findAwarded'> {
  readonly searches: string[] = [];
  private contracts: readonly PastContract[] | null = [];
  private hidden = 0;

  willFind(contracts: readonly PastContract[], hidden = 0): void {
    this.contracts = contracts;
    this.hidden = hidden;
  }

  goDown(): void {
    this.contracts = null;
  }

  findAwarded({ keyword, since, until = readToday() }: AwardedSearch): Promise<AwardedContracts> {
    this.searches.push(keyword);
    if (!this.contracts) {
      return Promise.reject(new Error('Contracts Finder is down'));
    }
    const contracts = this.contracts.filter(
      ({ awardedDate }) => awardedDate >= since && awardedDate <= until,
    );
    return Promise.resolve({ contracts, total: contracts.length + this.hidden });
  }
}

export function pastContract(
  title: string,
  awardedSupplier: string,
  awardedValue: number,
  valueHigh = 0,
  awardedDate = addYears(readToday(), -1),
): PastContract {
  return {
    id: randomUUID(),
    title,
    description: '',
    organisationName: 'A council',
    awardedSupplier,
    awardedValue,
    awardedDate,
    valueLow: 0,
    valueHigh,
    end: null,
  };
}

export function endingContract(title: string, buyer: string, end: string | null): PastContract {
  return {
    ...pastContract(title, 'The old supplier', 50_000),
    organisationName: buyer,
    end: end ? new Date(`${end}T00:00:00Z`) : null,
  };
}
