import { randomUUID } from 'node:crypto';
import type { AwardedSearch, ContractsFinder, PastContract } from '../winners/contracts-finder.js';

export class FakeContractsFinder implements Pick<ContractsFinder, 'findAwarded'> {
  readonly searches: string[] = [];
  private contracts: readonly PastContract[] | null = [];

  willFind(contracts: readonly PastContract[]): void {
    this.contracts = contracts;
  }

  goDown(): void {
    this.contracts = null;
  }

  findAwarded({ keyword }: AwardedSearch): Promise<PastContract[]> {
    this.searches.push(keyword);
    return this.contracts
      ? Promise.resolve([...this.contracts])
      : Promise.reject(new Error('Contracts Finder is down'));
  }
}

export function pastContract(
  title: string,
  awardedSupplier: string,
  awardedValue: number,
  valueHigh = 0,
): PastContract {
  return {
    id: randomUUID(),
    title,
    description: '',
    organisationName: 'A council',
    awardedSupplier,
    awardedValue,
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
