import type { Gap, ProofRequest } from '@tender/contract';
import { shortenTitle, toPlainText, type WeakBidText } from '@tender/text';
import { isStillOpen, readTitledSources } from '../bids/bid-sources.js';
import type { SavedBid } from '../bids/bids.queries.js';
import { planFollowUp } from './follow-up.js';
import type { ObjectionRow } from './helpers.queries.js';
import type { ProofRequestRow } from './proofs.queries.js';

export type WeakBid = WeakBidText & { saved: SavedBid; gaps: Gap[]; objections: ObjectionRow[] };

export function findWeakBids(bids: readonly SavedBid[], now: Date): WeakBid[] {
  return bids
    .filter((saved) => isStillOpen(saved, now))
    .toSorted((a, b) => a.notice.closesAt.getTime() - b.notice.closesAt.getTime())
    .map((saved) => {
      const objections = listOpenObjections(saved);
      return {
        saved,
        objections,
        tender: shortenTitle(saved.tender.title),
        gaps: objections.map((objection) => toGap(saved, objection)),
      };
    })
    .filter(({ gaps }) => gaps.length > 0);
}

export function findOpenRequest(
  weakBids: readonly WeakBid[],
  request: ProofRequestRow | null,
): ProofRequest | null {
  const objections = weakBids.flatMap((bid) => bid.objections);
  if (
    !request ||
    objections.length === 0 ||
    objections.some(({ createdAt }) => createdAt > request.askedAt)
  ) {
    return null;
  }
  const lastDay = Math.max(...weakBids.map(({ saved }) => saved.notice.closesAt.getTime()));
  const { at, kind } = planFollowUp({ ...request, helper: 'team' }, new Date(lastDay));
  return {
    id: request.id,
    askedAt: request.askedAt.toISOString(),
    askAgainAt: kind === 'askAgain' ? at : null,
  };
}

function listOpenObjections({ objections, promises }: SavedBid): ObjectionRow[] {
  return promises
    .filter(({ approval }) => approval === null)
    .flatMap(({ id }) =>
      objections.filter(({ isFixed, promiseId }) => !isFixed && promiseId === id),
    );
}

function toGap(saved: SavedBid, { id: objectionId, promiseId, reason }: ObjectionRow): Gap {
  const title = saved.promises.find(({ id }) => id === promiseId)?.title ?? '';
  return { objectionId, promise: toPlainText(title, readTitledSources(saved)), reason };
}
