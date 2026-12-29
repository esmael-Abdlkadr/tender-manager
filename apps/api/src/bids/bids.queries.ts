import type { Fact } from '@tender/contract';
import type { Wording } from '@tender/engine';
import { and, asc, desc, eq } from 'drizzle-orm';
import { listFacts } from '../company/company.queries.js';
import type { Transaction } from '../db/database.js';
import { approval, bid, bidPromise, draft } from '../db/schema.js';
import { readTenderAt, type TenderAtNotice } from '../tenders/tenders.queries.js';
import type { VisitorId } from '../visitors/visitor-id.js';

export type PromiseApproval = Wording & { promiseId: string; version: number };
export type PromiseDraft = Wording & { promiseId: string; meaning: string };

export type SavedPromise = {
  id: string;
  title: string;
  approval: PromiseApproval | null;
  draft: PromiseDraft | null;
};

export type SavedBid = TenderAtNotice & {
  id: string;
  facts: Fact[];
  promises: SavedPromise[];
};

export async function readBid(
  tx: Transaction,
  visitorId: VisitorId,
  bidId: string,
): Promise<SavedBid | null> {
  const [row] = await tx
    .select({ id: bid.id, noticeId: bid.noticeId })
    .from(bid)
    .where(and(eq(bid.visitorId, visitorId), eq(bid.id, bidId)));
  if (!row) {
    return null;
  }
  return {
    ...(await readTenderAt(tx, row.noticeId)),
    id: row.id,
    facts: await listFacts(tx, visitorId),
    promises: await listPromises(tx, visitorId, bidId),
  };
}

export async function findBidIdOfPromise(
  tx: Transaction,
  visitorId: VisitorId,
  promiseId: string,
): Promise<string | null> {
  const [row] = await tx
    .select({ bidId: bidPromise.bidId })
    .from(bidPromise)
    .where(and(eq(bidPromise.visitorId, visitorId), eq(bidPromise.id, promiseId)));
  return row?.bidId ?? null;
}

export async function insertBid(
  tx: Transaction,
  visitorId: VisitorId,
  bidId: string,
  noticeId: string,
): Promise<void> {
  await tx.insert(bid).values({ id: bidId, visitorId, noticeId });
}

export async function moveBidToNotice(
  tx: Transaction,
  visitorId: VisitorId,
  bidId: string,
  noticeId: string,
): Promise<void> {
  await tx
    .update(bid)
    .set({ noticeId })
    .where(and(eq(bid.visitorId, visitorId), eq(bid.id, bidId)));
}

export async function deleteBid(
  tx: Transaction,
  visitorId: VisitorId,
  bidId: string,
): Promise<boolean> {
  const { rowCount } = await tx
    .delete(bid)
    .where(and(eq(bid.visitorId, visitorId), eq(bid.id, bidId)));
  return rowCount === 1;
}

export async function insertPromises(
  tx: Transaction,
  visitorId: VisitorId,
  bidId: string,
  promises: readonly { id: string; title: string }[],
): Promise<void> {
  await tx
    .insert(bidPromise)
    .values(promises.map((promise, position) => ({ ...promise, position, visitorId, bidId })));
}

export async function insertApprovals(
  tx: Transaction,
  visitorId: VisitorId,
  approvals: readonly PromiseApproval[],
): Promise<void> {
  await tx.insert(approval).values(approvals.map((row) => ({ ...row, visitorId })));
}

export async function insertDrafts(
  tx: Transaction,
  visitorId: VisitorId,
  drafts: readonly PromiseDraft[],
): Promise<void> {
  await tx.insert(draft).values(drafts.map((row) => ({ ...row, visitorId })));
}

export async function deleteDraft(
  tx: Transaction,
  visitorId: VisitorId,
  promiseId: string,
): Promise<void> {
  await tx.delete(draft).where(and(eq(draft.visitorId, visitorId), eq(draft.promiseId, promiseId)));
}

async function listPromises(
  tx: Transaction,
  visitorId: VisitorId,
  bidId: string,
): Promise<SavedPromise[]> {
  const latestApproval = tx
    .selectDistinctOn([approval.promiseId])
    .from(approval)
    .where(eq(approval.visitorId, visitorId))
    .orderBy(approval.promiseId, desc(approval.version))
    .as('latest_approval');

  const rows = await tx
    .select()
    .from(bidPromise)
    .leftJoin(latestApproval, eq(latestApproval.promiseId, bidPromise.id))
    .leftJoin(draft, eq(draft.promiseId, bidPromise.id))
    .where(and(eq(bidPromise.visitorId, visitorId), eq(bidPromise.bidId, bidId)))
    .orderBy(asc(bidPromise.position));

  return rows.map((row) => ({
    id: row.bid_promise.id,
    title: row.bid_promise.title,
    approval: row.latest_approval,
    draft: row.draft,
  }));
}
