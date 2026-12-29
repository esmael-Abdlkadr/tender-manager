import type { PlanMove, Rescue } from '@tender/contract';
import {
  findRescue,
  type Helper,
  type Move,
  promiseStatus,
  type RescuePlan,
  type SourceId,
} from '@tender/engine';
import { questionDaySectionId } from '../tenders/notice-reader.js';
import type { SavedBid } from './bids.queries.js';
import { currentWording, readRules, readSources } from './bid-sources.js';

const factHelpers: Readonly<Partial<Record<SourceId, Helper>>> = {
  price: 'us',
  'team-free-from': 'team',
  'cyber-insurance': 'team',
};

export function readRescue(saved: SavedBid): Rescue | null {
  const sources = readSources(saved);
  const now = saved.notice.publishedAt;
  const promises = saved.promises.map((promise) => ({
    id: promise.key,
    wording: currentWording(promise),
  }));
  const isBroken = promises.some(
    ({ wording }) => promiseStatus({ wording, isApproved: true }, sources, now).kind === 'broken',
  );
  if (!isBroken) {
    return null;
  }
  const { plans, tried } = findRescue({
    promises,
    sources,
    now,
    whoChanges: (sourceId) => findHelper(saved, sourceId),
    otherWays: new Set(readRules(saved).flatMap(({ id, otherWay }) => (otherWay ? [id] : []))),
    refused: saved.questions.filter(({ isAgreed }) => isAgreed === false),
  });
  return { tried, plans: plans.map((plan) => describePlan(plan, saved)) };
}

export function canAskBuyer({ notice }: Pick<SavedBid, 'notice'>): boolean {
  const lastDay = notice.sections.find(({ id }) => id === questionDaySectionId);
  return Date.parse(lastDay?.text ?? notice.closesAt.toISOString()) > Date.now();
}

function findHelper(saved: SavedBid, sourceId: SourceId): Helper | null {
  if (sourceId === 'contract-start') {
    return canAskBuyer(saved) ? 'buyer' : null;
  }
  return factHelpers[sourceId] ?? null;
}

function describePlan({ id, moves }: RescuePlan, saved: SavedBid): Rescue['plans'][number] {
  return { id, moves: moves.map((move) => describeMove(move, saved)) };
}

function describeMove(move: Move, saved: SavedBid): PlanMove {
  const rules = readRules(saved);
  if (move.kind === 'otherWay') {
    const rule = rules.find(({ id }) => id === move.ruleId);
    return { ...move, title: rule?.title ?? move.ruleId, words: rule?.otherWay?.text ?? '' };
  }
  const { by, kind, sourceId, value } = move;
  const source = [...saved.facts, ...rules].find(({ id }) => id === sourceId);
  return {
    kind,
    by,
    sourceId,
    title: source?.title ?? sourceId,
    before: source?.value ?? value,
    after: value,
  };
}
