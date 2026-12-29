import type { EndingContract, MorningDecision, WatchedContract } from '@tender/contract';
import type { EndingContractRow, SavedContract } from './ending-contracts.queries.js';

const noticeUrl = 'https://www.contractsfinder.service.gov.uk/Notice/';

export function decideGreetings(contracts: readonly SavedContract[]): MorningDecision[] {
  const offered = contracts
    .filter(({ state }) => state === 'offered')
    .toSorted((left, right) => right.createdAt.getTime() - left.createdAt.getTime())
    .map(toEndingContract);
  return offered.length > 0 ? [{ kind: 'greet', contracts: offered }] : [];
}

export function listWatched(contracts: readonly SavedContract[]): WatchedContract[] {
  return contracts
    .filter(({ state }) => state === 'watched' || state === 'posted')
    .map((contract) => ({
      ...toEndingContract(contract),
      isPosted: contract.state === 'posted',
      email: contract.email,
    }));
}

export function toEndingContract(contract: EndingContractRow): EndingContract {
  const { buyer, endsAt, holder, id, noticeId, price, title } = contract;
  return {
    id,
    title,
    buyer,
    holder,
    price,
    endsAt: endsAt.toISOString(),
    url: `${noticeUrl}${encodeURIComponent(noticeId)}`,
  };
}
