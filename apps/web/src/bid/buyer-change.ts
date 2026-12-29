import type { Bid, BidPromise, Rule } from '@tender/contract';
import { sourcesOf } from '@tender/engine';

export type BuyerChange = {
  rules: Rule[];
  hitPromises: BidPromise[];
  otherPromises: BidPromise[];
};

export function readBuyerChange({ promises, rules }: Pick<Bid, 'promises' | 'rules'>): BuyerChange {
  const changedRules = rules.filter(({ before }) => before !== null);
  const isHit = (promise: BidPromise) => changedRules.some((rule) => usesSource(promise, rule.id));
  const firstHit = (rule: Rule) => promises.findIndex((promise) => usesSource(promise, rule.id));

  return {
    rules: changedRules.toSorted((left, right) => firstHit(left) - firstHit(right)),
    hitPromises: promises.filter(isHit),
    otherPromises: promises.filter((promise) => !isHit(promise)),
  };
}

export function usesSource({ draft, wording }: BidPromise, sourceId: string): boolean {
  return [draft, wording].some((text) => text !== null && sourcesOf(text).includes(sourceId));
}

export function isSafe({ status }: BidPromise): boolean {
  return status.kind === 'safe';
}
