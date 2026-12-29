import type { PlanMove } from '@tender/contract';
import { applyMoves, promiseStatus } from '@tender/engine';
import { currentWording, readSources } from './bid-sources.js';
import type { SavedBid } from './bids.queries.js';

export function saves(moves: readonly PlanMove[], saved: SavedBid, other: SavedBid): boolean {
  const changes = moves.filter((move) => move.kind === 'change');
  const isShared = changes.every(
    ({ by, sourceId }) =>
      by !== 'buyer' &&
      !saved.ownFactIds.includes(sourceId) &&
      !other.ownFactIds.includes(sourceId),
  );
  if (saved.id === other.id || !isShared || changes.length < moves.length) {
    return false;
  }
  const sources = readSources(other);
  const changed = applyMoves(
    sources,
    changes.map(({ after, by, kind, sourceId }) => ({ kind, by, sourceId, value: after })),
  );
  return hasBroken(other, sources) && !hasBroken(other, changed);
}

function hasBroken(saved: SavedBid, sources: ReturnType<typeof readSources>): boolean {
  return saved.promises.some(
    (promise) =>
      promiseStatus(
        { wording: currentWording(promise), isApproved: true },
        sources,
        saved.notice.publishedAt,
      ).kind === 'broken',
  );
}
