import { promiseStatus, reword } from '@tender/engine';
import type { Transaction } from '../db/database.js';
import type { VisitorId } from '../visitors/visitor-id.js';
import { readSources } from './bid-sources.js';
import {
  deleteDraft,
  insertApprovals,
  type PromiseApproval,
  readBid,
  type SavedBid,
  type SavedPromise,
} from './bids.queries.js';

export async function approveAgain(
  tx: Transaction,
  visitorId: VisitorId,
  bidId: string,
  isCovered: (promise: SavedPromise) => boolean,
): Promise<void> {
  const saved = await readBid(tx, visitorId, bidId);
  const approvals = saved?.promises
    .filter(isCovered)
    .flatMap(({ approval }) => (approval && renew(approval, saved)) ?? []);
  if (!approvals || approvals.length === 0) {
    return;
  }
  await insertApprovals(tx, visitorId, approvals);
  for (const { promiseId } of approvals) {
    await deleteDraft(tx, visitorId, promiseId);
  }
}

function renew(approval: PromiseApproval, saved: SavedBid): PromiseApproval | null {
  const sources = readSources(saved);
  const now = saved.notice.publishedAt;
  const isUnchanged = Object.entries(approval.sourceVersions).every(
    ([sourceId, version]) => sources.get(sourceId)?.version === version,
  );
  const wording = reword(approval, approval.sentence, sources, now);
  const isSafe = promiseStatus({ wording, isApproved: true }, sources, now).kind === 'safe';
  return isSafe && !isUnchanged
    ? { ...wording, promiseId: approval.promiseId, version: approval.version + 1 }
    : null;
}
