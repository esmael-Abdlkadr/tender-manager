import type { ContractsFinder, PastContract } from '../winners/contracts-finder.js';

export class FakeContractsFinder implements Pick<ContractsFinder, 'findAwarded'> {
  readonly searches: string[] = [];
  private contracts: readonly PastContract[] | null = [];

  willFind(contracts: readonly PastContract[]): void {
    this.contracts = contracts;
  }

  goDown(): void {
    this.contracts = null;
  }

  findAwarded(keyword: string): Promise<PastContract[]> {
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
  return { title, awardedSupplier, awardedValue, valueLow: 0, valueHigh };
}
