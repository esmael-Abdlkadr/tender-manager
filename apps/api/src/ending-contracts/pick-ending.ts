import type { PastContract } from '../winners/contracts-finder.js';
import { hasAllWords, toCompany } from '../winners/past-winners.js';

export type EndingContractFound = Pick<PastContract, 'description' | 'title'> & {
  noticeId: string;
  words: string;
  buyer: string;
  holder: string;
  pounds: number;
  endsAt: Date;
};

type Work = { buyer: string; words: string };

const monthsAhead = { first: 2, last: 12 };
const smallestWorth = 10_000;

export function pickEnding(
  words: string,
  contracts: readonly PastContract[],
  now: Date,
): EndingContractFound[] {
  const similar = contracts.flatMap((contract): EndingContractFound[] => {
    const { awardedSupplier: holder, awardedValue, description, end, id, title } = contract;
    return end && holder !== '' && hasAllWords(title, words)
      ? [
          {
            noticeId: id,
            words,
            title,
            description,
            buyer: contract.organisationName,
            holder,
            pounds: Math.round(awardedValue),
            endsAt: end,
          },
        ]
      : [];
  });
  const first = addMonths(now, monthsAhead.first);
  const last = addMonths(now, monthsAhead.last);
  return [...Map.groupBy(similar, ({ buyer }) => toCompany(buyer)).values()]
    .flatMap((sameBuyer) => sameBuyer.toSorted(byLastDay).slice(-1))
    .filter(({ endsAt, pounds }) => pounds >= smallestWorth && endsAt >= first && endsAt <= last);
}

export function isSameWork(
  { buyer, words }: Work,
  tender: { buyer: string; title: string },
): boolean {
  return toCompany(buyer) === toCompany(tender.buyer) && hasAllWords(tender.title, words);
}

function byLastDay(left: EndingContractFound, right: EndingContractFound): number {
  return left.endsAt.getTime() - right.endsAt.getTime();
}

function addMonths(date: Date, months: number): Date {
  const later = new Date(date);
  later.setUTCMonth(later.getUTCMonth() + months);
  return later;
}
