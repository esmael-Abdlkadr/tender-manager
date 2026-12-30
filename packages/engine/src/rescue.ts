import { amountOf, type Comparison, runCheck } from './check.js';
import { solveCheck } from './solve-check.js';
import type { Source, SourceId, Sources, Value } from './sources.js';
import type { Wording } from './wording.js';

export type Helper = 'us' | 'team' | 'buyer';

export type Move =
  | { kind: 'change'; by: Helper; sourceId: SourceId; value: Value }
  | { kind: 'otherWay'; promiseId: string; ruleId: SourceId };

export type RescuePlan = { id: string; moves: readonly Move[] };

export type Rescue = { tried: number; plans: readonly RescuePlan[] };

export type RescueInput = {
  promises: readonly { id: string; wording: Wording }[];
  sources: Sources;
  now: Date;
  whoChanges: (sourceId: SourceId) => Helper | null;
  otherWays: ReadonlySet<SourceId>;
  refused: readonly { sourceId: SourceId; value: Value; offer: Value | null }[];
};

type State = { sources: Sources; moves: readonly Move[] };
type FailedCheck = { promiseId: string; check: Comparison };

const longestPlan = 3;

export function findRescue(input: RescueInput): Rescue {
  const start: State = { sources: input.sources, moves: [] };
  const seen = new Set([planId(start.moves)]);
  const waiting: State[] = findFailed(start, input).length > 0 ? [start] : [];
  const working: State[] = [];

  for (const state of waiting) {
    for (const move of findMoves(state, input)) {
      const next = applyMove(state, move);
      const id = planId(next.moves);
      if (seen.has(id)) {
        continue;
      }
      seen.add(id);
      if (findFailed(next, input).length === 0) {
        working.push(next);
      } else if (next.moves.length < longestPlan) {
        waiting.push(next);
      }
    }
  }

  const plans = working
    .map(({ moves }) => ({ id: planId(moves), moves }))
    .filter((plan, _, all) => !all.some((other) => isPartOf(other, plan)))
    .toSorted((left, right) => effort(left) - effort(right));
  return { tried: seen.size - 1, plans };
}

export function applyMoves(sources: Sources, moves: readonly Move[]): Sources {
  return moves.reduce(
    (current, move) => applyMove({ sources: current, moves: [] }, move).sources,
    sources,
  );
}

function findMoves(state: State, input: RescueInput): Move[] {
  return findFailed(state, input).flatMap(({ check, promiseId }): Move[] => {
    const sourceIds = [check.left, ...(typeof check.right === 'string' ? [check.right] : [])];
    const changes = sourceIds.flatMap((sourceId): Move[] => {
      const by = input.whoChanges(sourceId);
      const value = by && !isMoved(state, sourceId) && solveCheck(check, sourceId, state.sources);
      return by && value && !isRefused(input, sourceId, value)
        ? [{ kind: 'change', by, sourceId, value }]
        : [];
    });
    const otherWays = sourceIds
      .filter((ruleId) => input.otherWays.has(ruleId))
      .map((ruleId): Move => ({ kind: 'otherWay', promiseId, ruleId }));
    return [...changes, ...otherWays];
  });
}

function findFailed({ moves, sources }: State, { now, promises }: RescueInput): FailedCheck[] {
  return promises.flatMap(({ id: promiseId, wording }) =>
    wording.checks
      .filter((check) => check.kind === 'comparison')
      .filter((check) => runCheck(check, sources, now) === 'failed')
      .filter((check) => !moves.some((move) => excuses(move, promiseId, check)))
      .map((check) => ({ promiseId, check })),
  );
}

function excuses(move: Move, promiseId: string, { left, right }: Comparison): boolean {
  return (
    move.kind === 'otherWay' &&
    move.promiseId === promiseId &&
    (move.ruleId === left || move.ruleId === right)
  );
}

function applyMove({ moves, sources }: State, move: Move): State {
  const source = move.kind === 'change' ? sources.get(move.sourceId) : undefined;
  if (move.kind === 'otherWay' || !source) {
    return { sources, moves: [...moves, move] };
  }
  const moved: Source = { ...source, value: move.value, version: source.version + 1 };
  return { sources: new Map(sources).set(source.id, moved), moves: [...moves, move] };
}

function isMoved({ moves }: State, sourceId: SourceId): boolean {
  return moves.some((move) => move.kind === 'change' && move.sourceId === sourceId);
}

function isRefused({ refused, sources }: RescueInput, sourceId: SourceId, value: Value): boolean {
  const now = sources.get(sourceId)?.value;
  return refused.some(
    (answer) =>
      answer.sourceId === sourceId &&
      (writeValue(answer.value) === writeValue(value) ||
        (answer.offer
          ? goesPast(value, answer.offer, answer.value)
          : goesAsFar(value, answer.value, now))),
  );
}

function goesPast(wanted: Value, offer: Value, refused: Value): boolean {
  const limit = amountOf(offer);
  const to = amountOf(wanted);
  return amountOf(refused) > limit ? to > limit : to < limit;
}

function goesAsFar(wanted: Value, refused: Value, now: Value | undefined): boolean {
  if (!now) {
    return false;
  }
  const from = amountOf(now);
  const limit = amountOf(refused);
  const to = amountOf(wanted);
  return limit > from ? to >= limit : limit < from && to <= limit;
}

function isPartOf(small: RescuePlan, large: RescuePlan): boolean {
  const steps = new Set(large.moves.map(moveId));
  return (
    small.moves.length < large.moves.length && small.moves.every((move) => steps.has(moveId(move)))
  );
}

function effort({ moves }: RescuePlan): number {
  const questions = moves.filter((move) => move.kind === 'change' && move.by !== 'us').length;
  return questions * longestPlan + moves.length;
}

function planId(moves: readonly Move[]): string {
  return moves.map(moveId).toSorted().join('+');
}

function moveId(move: Move): string {
  return move.kind === 'change'
    ? `${move.sourceId}=${writeValue(move.value)}`
    : `${move.promiseId}~${move.ruleId}`;
}

function writeValue(value: Value): string {
  switch (value.kind) {
    case 'money':
      return value.pence.toString();
    case 'number':
      return value.amount.toString();
    case 'instant':
      return value.time;
    case 'text':
      return value.text;
  }
}
