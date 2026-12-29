import { type Fact, type Goal, isPossibleFact, type PlanMove } from '@tender/contract';
import { type Reason, sourcesOfCheck, type Value } from '@tender/engine';
import {
  formatCount,
  formatDate,
  formatDateTime,
  formatMove,
  formatReason,
  formatValue,
  toPlainText,
} from '@tender/text';
import { toTitledSources } from '../bids/bid-sources.js';
import type { SavedBid } from '../bids/bids.queries.js';
import { toBid } from '../bids/saved-bid.js';
import type { FoundTenderRow } from '../scout/found-tender.js';
import { judgeTender } from '../scout/judge-tender.js';

export type FactChange = { factId: string; value: Value };
export type Way = { name: string; saved: SavedBid; planId: string; moves: readonly PlanMove[] };
export type Desk = {
  facts: readonly Fact[];
  bids: readonly SavedBid[];
  tenders: readonly FoundTenderRow[];
  taken: readonly FoundTenderRow[];
  goal: Goal;
};

const factsOfOneBid = new Set(['price', 'function-list']);
const mostWays = 3;
const privateLimit = 'A private limit of the company does not allow it.';

export function listChangeable({ facts }: Desk): Fact[] {
  return facts.filter(({ id, isPrivate }) => !isPrivate && !factsOfOneBid.has(id));
}

export function readFactValue({ id, value }: Fact, words: string): Value | null {
  const read = toValue(value.kind, words.trim());
  return read && isPossibleFact(id, read) ? read : null;
}

export function withFacts(desk: Desk, changes: readonly FactChange[]): Desk {
  const change = (fact: Fact): Fact => {
    const found = changes.find(({ factId }) => factId === fact.id);
    return found ? { ...fact, value: found.value, version: fact.version + 1 } : fact;
  };
  return {
    ...desk,
    facts: desk.facts.map(change),
    bids: desk.bids.map((saved) => ({
      ...saved,
      facts: saved.facts.map((fact) => (saved.ownFactIds.includes(fact.id) ? fact : change(fact))),
    })),
  };
}

export function withPrice({ facts, ...saved }: SavedBid, price: Value): SavedBid {
  return {
    ...saved,
    facts: facts.map((fact) =>
      fact.id === 'price' ? { ...fact, value: price, version: fact.version + 1 } : fact,
    ),
  };
}

export function nameBid(index: number): string {
  return `bid-${index + 1}`;
}

export function findBid({ bids }: Desk, name: string): SavedBid | undefined {
  return bids.find((_, index) => nameBid(index) === name);
}

export function listWays({ bids }: Desk, changes: readonly FactChange[]): Way[] {
  const changed = new Set(changes.map(({ factId }) => factId));
  return bids.flatMap((saved, index) => {
    const { questions, rescue } = toBid(saved);
    const isWaiting = questions.some(({ isAgreed }) => isAgreed === null);
    return isWaiting
      ? []
      : (rescue?.plans ?? [])
          .filter(
            ({ moves }) =>
              !moves.some((move) => move.kind === 'change' && changed.has(move.sourceId)),
          )
          .slice(0, mostWays)
          .map(({ id: planId, moves }, way) => ({
            name: `${nameBid(index)}-way-${way + 1}`,
            saved,
            planId,
            moves,
          }));
  });
}

export function listBroken(saved: SavedBid): string[] {
  const bid = toBid(saved);
  const sources = toTitledSources(bid);
  const privateIds = new Set(bid.facts.filter(({ isPrivate }) => isPrivate).map(({ id }) => id));
  const isPrivate = (reason: Reason) =>
    'check' in reason && sourcesOfCheck(reason.check).some((id) => privateIds.has(id));
  return bid.promises.flatMap(({ status }) =>
    status.kind === 'broken'
      ? status.reasons.map((reason) =>
          isPrivate(reason) ? privateLimit : formatReason(reason, sources),
        )
      : [],
  );
}

export function describeBids(desk: Desk, changes: readonly FactChange[] = []): string[] {
  const ways = listWays(desk, changes);
  return desk.bids.map((saved, index) => {
    const broken = listBroken(saved);
    const waysOut = ways.filter((way) => way.saved === saved);
    return [
      `${nameBid(index)}: ${saved.tender.title}.`,
      ...(broken.length === 0
        ? ['Not broken.']
        : [
            `BROKEN: ${broken.join(' ')}`,
            waysOut.length === 0
              ? 'No way to save it.'
              : `Ways to save it: ${waysOut.map(({ moves, name }) => `${name}: ${moves.map(formatMove).join('. ')}`).join('; ')}.`,
          ]),
    ].join(' ');
  });
}

export function describeBid(saved: SavedBid): string[] {
  const bid = toBid(saved);
  const sources = toTitledSources(bid);
  const price = bid.facts.find(({ id }) => id === 'price');
  return [
    `${bid.title}. Buyer: ${bid.buyer}. It closes on ${formatDateTime(bid.notice.closesAt)}.`,
    ...(price ? [`Our price: ${formatValue(price.value)}.`] : []),
    ...bid.rules.map(({ title, value }) => `Rule of the buyer: ${title}: ${formatValue(value)}.`),
    ...bid.promises.map(({ draft, status, title, wording }) =>
      [
        `Answer to “${toPlainText(title, sources)}” (${status.kind}):`,
        toPlainText((draft ?? wording).sentence, sources) || 'nothing yet.',
      ].join(' '),
    ),
    ...bid.objections
      .filter(({ isFixed }) => !isFixed)
      .map(({ reason }) => `Weak point: ${reason}`),
  ];
}

export function nameTender(index: number): string {
  return `tender-${index + 1}`;
}

export function findTender({ tenders }: Desk, name: string): FoundTenderRow | undefined {
  return tenders.find((_, index) => nameTender(index) === name);
}

export function describeTender({ facts }: Desk, found: FoundTenderRow): string {
  const { rules } = judgeTender(found, facts, false);
  const problems = rules
    .filter(({ result }) => result === 'notMet' || result === 'path')
    .map(({ advice, requirement }) => [requirement, advice].filter(Boolean).join(' '));
  return [
    `${found.title}.`,
    `Buyer: ${found.buyer}.`,
    found.value ? `Highest price: ${formatValue(found.value)}.` : 'The notice gives no price.',
    `Closes on ${formatDate(found.closesAt.toISOString())}.`,
    found.startsAt
      ? `Starts on ${formatDate(found.startsAt.toISOString())}.`
      : 'The notice gives no first day.',
    ...problems.map((problem) => `Problem: ${problem}`),
  ].join(' ');
}

export function describeChanges(desk: Desk, changes: readonly FactChange[]): string {
  return changes
    .map(({ factId, value }) => {
      const title = desk.facts.find(({ id }) => id === factId)?.title ?? factId;
      return `“${title}” is ${formatValue(value)}`;
    })
    .join(' and ');
}

export function describeBreaks(before: Desk, after: Desk): string {
  const broken = after.bids.filter((saved) => listBroken(saved).length > 0);
  const wasBroken = before.bids.filter((saved) => listBroken(saved).length > 0).length;
  return broken.length === 0
    ? `I tried it on a copy of ${formatCount(after.bids.length, 'bid')}. Nothing breaks.`
    : `I tried it on a copy of ${formatCount(after.bids.length, 'bid')}. ${formatCount(broken.length, 'bid')} would be broken, ${wasBroken} before.`;
}

function toValue(kind: Value['kind'], words: string): Value | null {
  switch (kind) {
    case 'text':
      return words ? { kind, text: words } : null;
    case 'instant':
      return isDay(words) ? { kind, time: new Date(`${words} UTC`).toISOString() } : null;
    case 'money':
    case 'number': {
      const digits = words.replaceAll(/[£,\s]|GBP/g, '');
      const amount = Number(digits);
      if (digits === '' || !Number.isFinite(amount)) {
        return null;
      }
      return kind === 'money' ? { kind, pence: Math.round(amount * 100) } : { kind, amount };
    }
  }
}

function isDay(words: string): boolean {
  return (
    /^(\d{4}-\d{2}-\d{2}|\d{1,2} [A-Za-z]+ \d{4})$/.test(words) &&
    !Number.isNaN(Date.parse(`${words} UTC`))
  );
}
