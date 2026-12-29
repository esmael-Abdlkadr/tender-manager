import { goalSchema, type OrderAction } from '@tender/contract';
import { money, numbersIn } from '@tender/engine';
import { isDeepStrictEqual } from 'node:util';
import { withRule } from '../scout/with-rule.js';
import { readToday, toPeriod } from '../winners/period.js';
import {
  type Desk,
  type FactChange,
  findBid,
  findTender,
  listBroken,
  listChangeable,
  listWays,
  readFactValue,
  withFacts,
  withPrice,
} from './desk.js';
import type { AnswerMove, Look, Move, MoveInput, PlannedAction } from './next-move.js';

type Read<T> = { value: T } | { problem: string };

const innerNames = /\b(bid|way|tender)-\d+/;
const saysDone =
  /\b(have|has|was|were) (now |already )?(added|asked|changed|deleted|limited|lowered|noted|remembered|removed|saved|set|started|stopped|updated)\b/i;
const asksToStop = /\b(stop|drop|cancel|quit|close|delete|remove|leave|withdraw|end)\b/i;

export function findMoveProblems(
  move: Move,
  input: MoveInput,
  desk: Desk,
  tried: readonly FactChange[],
): string[] {
  switch (move.tool) {
    case 'tryFacts':
      return move.facts.flatMap((fact) => problemOf(readChange(desk, fact)));
    case 'readBid':
      return findBid(desk, move.bid) ? [] : [`There is no bid "${move.bid}".`];
    case 'searchTenders':
    case 'findEnding':
      return checkRepeat(move, input);
    case 'findWinners':
      return [...checkRepeat(move, input), ...checkPeriod(move)];
    case 'answer':
      return [
        ...checkWords(move, input),
        ...checkActions(move, desk, tried),
        ...checkStarts(move, input, desk),
        ...checkStops(move, input, desk),
      ];
  }
}

export function readChanges(desk: Desk, facts: Extract<Look, { tool: 'tryFacts' }>['facts']) {
  return facts.flatMap((fact) => valueOf(readChange(desk, fact)));
}

export function toOrderActions({ actions }: AnswerMove, desk: Desk): OrderAction[] {
  const changes = readPlannedChanges(actions, desk);
  const planned = actions.flatMap((action) => valueOf(readAction(action, desk, changes)));
  return planned.filter(
    (action, index) => !planned.slice(0, index).some((other) => isDeepStrictEqual(other, action)),
  );
}

function checkActions({ actions }: AnswerMove, desk: Desk, tried: readonly FactChange[]): string[] {
  const changes = readPlannedChanges(actions, desk);
  const untried = changes.filter(
    (change) => !tried.some((known) => isDeepStrictEqual(known, change)),
  );
  return [
    ...actions.flatMap((action) => problemOf(readAction(action, desk, changes))),
    ...untried.map(({ factId }) => `Use tryFacts for "${factId}" before you plan to change it.`),
  ];
}

function checkStarts({ actions }: AnswerMove, { looks }: MoveInput, desk: Desk): string[] {
  const shown = looks.flatMap(({ result }) => result);
  return actions
    .filter(({ kind, target }) => kind === 'startBid' && findTender(desk, target))
    .filter(({ target }) => !shown.some((line) => line.startsWith(`${target}: `)))
    .map(({ target }) => `No search showed "${target}". Search first, or do not start it.`);
}

function checkStops({ actions }: AnswerMove, { order }: MoveInput, desk: Desk): string[] {
  if (asksToStop.test(order)) {
    return [];
  }
  const changes = readPlannedChanges(actions, desk);
  const ways = listWays(withFacts(desk, changes), changes);
  return actions
    .filter(({ kind }) => kind === 'stopBid')
    .flatMap(({ target }) => {
      const way = ways.find(({ name }) => name.startsWith(`${target}-way-`));
      return way
        ? [`"${target}" has a way to save it. Use saveBid with "${way.name}", do not stop it.`]
        : [];
    });
}

function checkWords({ actions, words }: AnswerMove, input: MoveInput): string[] {
  const known = new Set(numbersIn(JSON.stringify(input)));
  const unknown = numbersIn(words).filter((number) => !known.has(number));
  return [
    ...unknown.map((number) => `The number ${number} in "words" is not in the input.`),
    ...(innerNames.test(words) ? ['Do not write names like "bid-1" in "words".'] : []),
    ...(actions.length > 0 && saysDone.test(words)
      ? ['Nothing is done before the yes. Write "we will" and not "we have" in "words".']
      : []),
  ];
}

function readPlannedChanges(actions: readonly PlannedAction[], desk: Desk): FactChange[] {
  return actions.flatMap(({ kind, target: factId, value }) =>
    kind === 'changeFact' ? valueOf(readChange(desk, { factId, value })) : [],
  );
}

function readChange(
  desk: Desk,
  { factId, value: words }: { factId: string; value: string },
): Read<FactChange> {
  const fact = listChangeable(desk).find(({ id }) => id === factId);
  if (!fact) {
    return { problem: `There is no fact "${factId}" that you can change.` };
  }
  const value = readFactValue(fact, words);
  return value
    ? { value: { factId, value } }
    : { problem: `"${words}" is not a possible value for "${factId}".` };
}

function readAction(
  { kind, target, value }: PlannedAction,
  desk: Desk,
  changes: readonly FactChange[],
): Read<OrderAction> {
  const changed = withFacts(desk, changes);
  switch (kind) {
    case 'changeFact':
      return readFactAction(desk, target, value);
    case 'saveBid': {
      const way = listWays(changed, changes).find(({ name }) => name === target);
      return way
        ? {
            value: {
              kind,
              bidId: way.saved.id,
              tender: way.saved.tender.title,
              planId: way.planId,
              moves: [...way.moves],
            },
          }
        : {
            problem: `There is no way "${target}" with the facts in your actions. If you tried a change, put it in the actions too.`,
          };
    }
    case 'changePrice':
      return readPrice(changed, target, value);
    case 'stopBid': {
      const saved = findBid(desk, target);
      return saved
        ? { value: { kind, bidId: saved.id, tender: saved.tender.title } }
        : { problem: `There is no bid "${target}".` };
    }
    case 'startBid':
      return readStart(desk, target);
    case 'remember':
      return readRule(desk, value);
    case 'changeBudget':
      return readBudget(desk, value);
  }
}

function readFactAction(desk: Desk, factId: string, words: string): Read<OrderAction> {
  const change = readChange(desk, { factId, value: words });
  const fact = desk.facts.find(({ id }) => id === factId);
  if ('problem' in change || !fact) {
    return 'problem' in change ? change : { problem: `There is no fact "${factId}".` };
  }
  const { title, value: before } = fact;
  return { value: { kind: 'changeFact', factId, title, before, after: change.value.value } };
}

function readRule({ goal }: Desk, words: string): Read<OrderAction> {
  const rule = words.trim();
  return rule !== '' && goalSchema.safeParse(withRule(goal, rule)).success
    ? { value: { kind: 'remember', rule } }
    : { problem: 'The sentence to remember is empty or too long. Make it shorter.' };
}

function readBudget({ goal }: Desk, words: string): Read<OrderAction> {
  const maximumPounds = Number(words.replaceAll(/[£,\s]|GBP/g, ''));
  return goalSchema.safeParse({ ...goal, maximumPounds }).success
    ? {
        value: {
          kind: 'changeBudget',
          before: money(goal.maximumPounds),
          after: money(maximumPounds),
        },
      }
    : { problem: `"${words}" is not a possible highest price.` };
}

function readStart(desk: Desk, name: string): Read<OrderAction> {
  const found = findTender(desk, name);
  if (!found) {
    return { problem: `There is no tender "${name}".` };
  }
  const { buyer, closesAt, id: tenderId, startsAt, title: tender, value } = found;
  return startsAt && value
    ? {
        value: { kind: 'startBid', tenderId, tender, buyer, closesAt: closesAt.toISOString() },
      }
    : { problem: `"${name}" gives no price or no first day, so I cannot start it.` };
}

function readPrice(desk: Desk, name: string, words: string): Read<OrderAction> {
  const saved = findBid(desk, name);
  const price = saved?.facts.find(({ id }) => id === 'price');
  const after = price && readFactValue(price, words);
  if (!saved || !price || after?.kind !== 'money') {
    return { problem: `There is no bid "${name}", or "${words}" is not a price.` };
  }
  const old = new Set(listBroken(saved));
  const broken = listBroken(withPrice(saved, after)).filter((reason) => !old.has(reason));
  if (broken.length > 0) {
    return { problem: `This price breaks the bid: ${broken.join(' ')}` };
  }
  return {
    value: {
      kind: 'changePrice',
      bidId: saved.id,
      tender: saved.tender.title,
      before: price.value,
      after,
    },
  };
}

function checkRepeat(look: Look, { looks }: MoveInput): string[] {
  return looks.some(({ move }) => isDeepStrictEqual(move, look))
    ? ['You did this move before. Do another one.']
    : [];
}

function checkPeriod({ since, until }: Extract<Look, { tool: 'findWinners' }>): string[] {
  const { until: lastDay } = toPeriod(since, until);
  return (since ?? '') > lastDay || lastDay > readToday()
    ? ['"since" must be before "until", and "until" must not be in the future.']
    : [];
}

function problemOf(read: Read<unknown>): string[] {
  return 'problem' in read ? [read.problem] : [];
}

function valueOf<T>(read: Read<T>): T[] {
  return 'value' in read ? [read.value] : [];
}
