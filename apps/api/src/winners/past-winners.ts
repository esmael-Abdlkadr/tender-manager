import type { Value } from '@tender/engine';
import { formatCount, formatMoney } from '@tender/text';
import type { PastContract } from './contracts-finder.js';

type Money = Extract<Value, { kind: 'money' }>;

export type PastWinners = {
  words: string;
  count: number;
  winners: { name: string; count: number }[];
  prices: readonly number[];
  discount: { count: number; percent: number } | null;
};

const fewestContracts = 5;
const fewestDiscounts = 3;
const lowestRealPrice = 1_000;
const lowestShare = 0.3;
const companyForms = /\b(limited|ltd|plc|llp|inc|uk)\b/g;

export function readPastWinners(
  words: string,
  contracts: readonly PastContract[],
): PastWinners | null {
  const similar = contracts.filter(
    ({ awardedSupplier, awardedValue, title }) =>
      hasAllWords(title, words) && awardedSupplier !== '' && awardedValue >= lowestRealPrice,
  );
  if (similar.length < fewestContracts) {
    return null;
  }
  return {
    words,
    count: similar.length,
    winners: countWinners(similar),
    prices: similar.map(({ awardedValue }) => awardedValue),
    discount: findDiscount(similar),
  };
}

export function describePastWinners({ count, discount, prices, winners }: PastWinners): string[] {
  const [low, middle, high] = [0.25, 0.5, 0.75].map((part) => formatPounds(findPart(prices, part)));
  return [
    `${count} similar contracts are public.`,
    `Most wins: ${winners.map((winner) => `${winner.name} (${winner.count})`).join(', ')}.`,
    `The middle price was ${middle}. Half of them were between ${low} and ${high}.`,
    discount
      ? `In ${formatCount(discount.count, 'contract')} the winner was cheaper than the budget. The middle was ${discount.percent}% of the budget.`
      : 'The buyers do not show how much cheaper than the budget the winners were.',
  ];
}

export function comparePrice({ prices }: PastWinners, { pence }: Money): string {
  const cheaper = prices.filter((price) => price * 100 < pence).length;
  return `Our price is ${formatMoney(pence)}. ${cheaper} of the ${prices.length} winners were cheaper.`;
}

export function hasAllWords(title: string, words: string): boolean {
  const text = title.toLowerCase();
  return words
    .toLowerCase()
    .split(/\W+/)
    .every((word) => text.includes(word));
}

function countWinners(contracts: readonly PastContract[]): PastWinners['winners'] {
  const byCompany = Map.groupBy(contracts, ({ awardedSupplier }) => toCompany(awardedSupplier));
  return [...byCompany.values()]
    .map((wins) => ({ name: wins[0]?.awardedSupplier ?? '', count: wins.length }))
    .toSorted((left, right) => right.count - left.count)
    .slice(0, 3);
}

export function toCompany(name: string): string {
  return name
    .toLowerCase()
    .replace(companyForms, '')
    .replaceAll(/[^a-z0-9]/g, '');
}

function findDiscount(contracts: readonly PastContract[]): PastWinners['discount'] {
  const shares = contracts
    .map(({ awardedValue, valueHigh, valueLow }) => awardedValue / Math.max(valueHigh, valueLow))
    .filter((share) => share >= lowestShare && share < 1);
  return shares.length < fewestDiscounts
    ? null
    : { count: shares.length, percent: Math.round(findPart(shares, 0.5) * 100) };
}

function findPart(amounts: readonly number[], part: number): number {
  const inOrder = amounts.toSorted((left, right) => left - right);
  return inOrder[Math.floor((inOrder.length - 1) * part)] ?? 0;
}

function formatPounds(pounds: number): string {
  return formatMoney(Math.round(pounds) * 100);
}
