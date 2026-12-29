import type { Fact, Goal, JudgedRule, JudgedTender } from '@tender/contract';
import {
  type Check,
  compare,
  type Comparison,
  type Decision,
  instant,
  money,
  number,
  runCheck,
  type Value,
} from '@tender/engine';
import {
  formatDate,
  formatReason,
  formatValue,
  type TitledSource,
  type TitledSources,
} from '@tender/text';
import { noticeUrl } from '../tenders/notice-reader.js';
import type { FoundTenderRow } from './found-tender.js';
import type { RuleLimit, StrictRule } from './read-rules.js';

type Judge = { sources: TitledSources; lowestPrice: Value | null };

const contractValue = 'contract-value';
const contractStart = 'contract-start';
const teamFreeFrom = 'team-free-from';
export const bestFirst: readonly Decision[] = ['bid', 'bidIf', 'readFile', 'notRead', 'doNotBid'];

export type Judgement = Omit<JudgedTender, 'bidId'>;

export function fitsGoal(
  { description, title, value }: Pick<FoundTenderRow, 'title' | 'description' | 'value'>,
  { maximumPounds, words }: Goal,
): boolean {
  const text = `${title} ${description}`.toLowerCase();
  const wanted = words
    .toLowerCase()
    .split(/[\s,]+/)
    .filter(Boolean);
  const isInBudget = value?.kind !== 'money' || value.pence <= maximumPounds * 100;
  return isInBudget && (wanted.length === 0 || wanted.some((word) => text.includes(word)));
}

export function judgeTenders(
  tenders: readonly FoundTenderRow[],
  facts: readonly Fact[],
  exampleId: string,
): Judgement[] {
  return tenders
    .map((tender) => judgeTender(tender, facts, tender.id === exampleId))
    .toSorted(
      (left, right) =>
        bestFirst.indexOf(left.decision) - bestFirst.indexOf(right.decision) ||
        Date.parse(left.closesAt) - Date.parse(right.closesAt),
    );
}

export function judgeTender(
  tender: FoundTenderRow,
  facts: readonly Fact[],
  isExample: boolean,
): Judgement {
  const { buyer, closesAt, hasVat, id, noticeId, publishedAt, title, value } = tender;
  const judge: Judge = {
    sources: new Map([...facts, ...readTenderSources(tender)].map((source) => [source.id, source])),
    lowestPrice: isExample
      ? (facts.find((fact) => fact.id === 'lowest-price')?.value ?? null)
      : null,
  };
  const rules = [
    ...(tender.startsAt ? [judgeStart(judge)] : []),
    ...(tender.rules ?? []).map((rule) => judgeRule(rule, judge)),
  ];

  return {
    id,
    title,
    buyer,
    url: noticeUrl(noticeId),
    publishedAt: publishedAt.toISOString(),
    closesAt: closesAt.toISOString(),
    value,
    hasVat,
    decision: decide(tender, rules),
    rules,
  };
}

function decide({ rules }: FoundTenderRow, judged: readonly JudgedRule[]): Decision {
  if (judged.some(({ result }) => result === 'notMet')) {
    return 'doNotBid';
  }
  if (!rules) {
    return 'notRead';
  }
  if (rules.length === 0) {
    return 'readFile';
  }
  return judged.every(({ result }) => result === 'met') ? 'bid' : 'bidIf';
}

function judgeStart({ sources }: Judge): JudgedRule {
  const check = compare(contractStart, 'atLeast', teamFreeFrom);
  const start = sources.get(contractStart)?.value;
  const freeFrom = sources.get(teamFreeFrom)?.value;
  const judged = {
    title: 'Start of the contract',
    quote: null,
    ...describeCheck(check, sources),
    requirement: freeFrom ? `Our team is free from ${formatValue(freeFrom)}.` : null,
  };
  return judged.result === 'notMet' && start?.kind === 'instant'
    ? { ...judged, result: 'path', advice: `Free the team by ${formatDate(start.time)}.` }
    : judged;
}

function judgeRule({ limit, otherWay, quote, title }: StrictRule, judge: Judge): JudgedRule {
  const check = limit && toCheck(limit, judge.sources);
  const judged = {
    title,
    quote,
    ...(check ? describeCheck(check, judge.sources) : unknownRule),
  };
  if (judged.result === 'met') {
    return judged;
  }
  if (limit?.isTimesPrice && judged.result === 'notMet') {
    return { ...judged, ...findPrice(limit, judge) };
  }
  return otherWay
    ? { ...judged, result: 'path', advice: `The buyer also accepts: “${otherWay}”` }
    : judged;
}

const unknownRule = {
  result: 'unknown',
  requirement: null,
  actual: null,
  advice: 'No company fact answers this. Ask the team.',
} satisfies Partial<JudgedRule>;

function describeCheck(
  check: Comparison,
  sources: TitledSources,
): Omit<JudgedRule, 'title' | 'quote'> {
  const result = runCheck(check, sources, new Date(0));
  if (result === 'cannotCompare') {
    return unknownRule;
  }
  const actual = sources.get(check.left)?.value;
  return {
    result: result === 'failed' ? 'notMet' : 'met',
    requirement: formatReason({ kind: 'checkFailed', check: check satisfies Check }, sources),
    actual: actual ? formatValue(actual) : null,
    advice: null,
  };
}

function findPrice(
  { amount, factId }: RuleLimit,
  { lowestPrice, sources }: Judge,
): Pick<JudgedRule, 'result' | 'advice'> {
  const fact = sources.get(factId)?.value;
  if (fact?.kind !== 'money') {
    return unknownRule;
  }
  const highest = money(Math.floor(fact.pence / 100 / amount));
  const isTooLow =
    lowestPrice?.kind === 'money' && highest.kind === 'money' && highest.pence < lowestPrice.pence;
  return isTooLow
    ? {
        result: 'notMet',
        advice: `We could offer ${formatValue(highest)} at most, and our lowest price is ${formatValue(lowestPrice)}.`,
      }
    : { result: 'path', advice: `Offer ${formatValue(highest)} or less.` };
}

function toCheck(
  { amount, factId, isTimesPrice, operator }: RuleLimit,
  sources: TitledSources,
): Comparison {
  if (isTimesPrice) {
    return compare(factId, operator, contractValue, amount);
  }
  const isMoney = sources.get(factId)?.value.kind === 'money';
  return compare(factId, operator, isMoney ? money(amount) : number(amount));
}

function readTenderSources({ startsAt, value }: FoundTenderRow): TitledSource[] {
  return [
    ...(value ? [{ id: contractValue, title: 'Contract value', version: 1, value }] : []),
    ...(startsAt
      ? [
          {
            id: contractStart,
            title: 'Contract start',
            version: 1,
            value: instant(startsAt.toISOString()),
          },
        ]
      : []),
  ];
}
