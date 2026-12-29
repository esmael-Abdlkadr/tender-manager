import type { Fact, FileCheck, Job } from '@tender/contract';
import type { Wording } from '@tender/engine';
import { and, asc, desc, eq, inArray } from 'drizzle-orm';
import { listFacts } from '../company/company.queries.js';
import type { Transaction } from '../db/database.js';
import { approval, bid, bidPromise, draft, fileCheck, job } from '../db/schema.js';
import { findFirstDraft, type SavedFirstDraft } from '../first-draft/first-draft.queries.js';
import { type FileRuleRow, listFileRules } from '../file-rules/file-rules.queries.js';
import { withFileRules } from '../file-rules/with-file-rules.js';
import {
  findNextNotice,
  type NoticeTime,
  readTenderAt,
  type TenderAtNotice,
} from '../tenders/tenders.queries.js';
import { findBuyerQuestion, type SavedQuestion } from '../emails/emails.queries.js';
import type { VisitorId } from '../visitors/visitor-id.js';
import type { Outline } from './outline.js';

export type PromiseApproval = Wording & { promiseId: string; version: number };
export type PromiseDraft = Wording & {
  promiseId: string;
  meaning: string;
  unproven: readonly string[];
  model: string;
  answeredAt: Date;
  isSavedAnswer: boolean;
};

export type SavedPromise = {
  id: string;
  key: string;
  title: string;
  outline: Outline | null;
  approval: PromiseApproval | null;
  draft: PromiseDraft | null;
  job: Job | null;
};

export type SavedFileCheck = { note: string; checkedAt: Date };

export type BidStart = { id: string; round: number };

export type SavedBid = TenderAtNotice & {
  id: string;
  round: number;
  nextNotice: NoticeTime | null;
  firstDraft: SavedFirstDraft | null;
  fileRules: FileRuleRow[];
  fileCheck: SavedFileCheck | null;
  buyerQuestion: SavedQuestion | null;
  facts: Fact[];
  promises: SavedPromise[];
};

export async function readBid(
  tx: Transaction,
  visitorId: VisitorId,
  bidId: string,
): Promise<SavedBid | null> {
  const [row] = await tx
    .select({ id: bid.id, round: bid.round, noticeId: bid.noticeId })
    .from(bid)
    .where(and(eq(bid.visitorId, visitorId), eq(bid.id, bidId)));
  if (!row) {
    return null;
  }
  const current = await readTenderAt(tx, row.noticeId);
  const fileRules = await listFileRules(tx, visitorId, bidId);
  const firstDraft = await findFirstDraft(tx, visitorId, bidId);
  return {
    ...current,
    id: row.id,
    round: row.round,
    ruleVersions: withFileRules(current.ruleVersions, fileRules),
    fileRules,
    nextNotice: await findNextNotice(tx, current.notice),
    firstDraft,
    fileCheck: await findFileCheck(tx, visitorId, bidId, row.noticeId),
    buyerQuestion: await findBuyerQuestion(tx, visitorId, { bidId, noticeId: row.noticeId }),
    facts: await listFacts(tx, visitorId),
    promises: await listPromises(tx, visitorId, bidId, firstDraft),
  };
}

export async function insertBid(
  tx: Transaction,
  visitorId: VisitorId,
  { id, round }: BidStart,
  noticeId: string,
): Promise<void> {
  await tx.insert(bid).values({ id, round, visitorId, noticeId });
}

export async function deleteBid(
  tx: Transaction,
  visitorId: VisitorId,
  bidId: string,
): Promise<BidStart | null> {
  const [row] = await tx
    .delete(bid)
    .where(and(eq(bid.visitorId, visitorId), eq(bid.id, bidId)))
    .returning({ id: bid.id, round: bid.round });
  return row ?? null;
}

export async function moveBid(
  tx: Transaction,
  visitorId: VisitorId,
  bidId: string,
  noticeId: string,
): Promise<void> {
  const ofBid = and(eq(bid.visitorId, visitorId), eq(bid.id, bidId));
  await tx.update(bid).set({ noticeId }).where(ofBid);

  const promiseIds = tx
    .select({ id: bidPromise.id })
    .from(bidPromise)
    .where(and(eq(bidPromise.visitorId, visitorId), eq(bidPromise.bidId, bidId)));
  await tx
    .delete(draft)
    .where(and(eq(draft.visitorId, visitorId), inArray(draft.promiseId, promiseIds)));
}

export async function insertFileCheck(
  tx: Transaction,
  visitorId: VisitorId,
  bidId: string,
  check: FileCheck,
): Promise<void> {
  await tx.insert(fileCheck).values({ ...check, visitorId, bidId });
}

async function findFileCheck(
  tx: Transaction,
  visitorId: VisitorId,
  bidId: string,
  noticeId: string,
): Promise<SavedFileCheck | null> {
  const [row] = await tx
    .select({ note: fileCheck.note, checkedAt: fileCheck.checkedAt })
    .from(fileCheck)
    .where(
      and(
        eq(fileCheck.visitorId, visitorId),
        eq(fileCheck.bidId, bidId),
        eq(fileCheck.noticeId, noticeId),
      ),
    );
  return row ?? null;
}

export async function insertPromises(
  tx: Transaction,
  visitorId: VisitorId,
  bidId: string,
  promises: readonly Pick<SavedPromise, 'id' | 'key' | 'title' | 'outline'>[],
  firstPosition = 0,
): Promise<void> {
  await tx.insert(bidPromise).values(
    promises.map((promise, index) => ({
      ...promise,
      position: firstPosition + index,
      visitorId,
      bidId,
    })),
  );
}

export async function insertApprovals(
  tx: Transaction,
  visitorId: VisitorId,
  approvals: readonly PromiseApproval[],
): Promise<void> {
  await tx.insert(approval).values(approvals.map((row) => ({ ...row, visitorId })));
}

export async function findPromiseId(
  tx: Transaction,
  visitorId: VisitorId,
  bidId: string,
  key: string,
): Promise<string | null> {
  const [row] = await tx
    .select({ id: bidPromise.id })
    .from(bidPromise)
    .where(
      and(
        eq(bidPromise.visitorId, visitorId),
        eq(bidPromise.bidId, bidId),
        eq(bidPromise.key, key),
      ),
    );
  return row?.id ?? null;
}

export async function saveDrafts(
  tx: Transaction,
  visitorId: VisitorId,
  drafts: readonly PromiseDraft[],
): Promise<void> {
  for (const row of drafts) {
    await deleteDraft(tx, visitorId, row.promiseId);
    await tx.insert(draft).values({ ...row, visitorId });
  }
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
  firstDraft: SavedFirstDraft | null,
): Promise<SavedPromise[]> {
  const draftedAt = firstDraft?.state === 'done' ? firstDraft.touchedAt : null;
  const latestApproval = tx
    .selectDistinctOn([approval.promiseId])
    .from(approval)
    .where(eq(approval.visitorId, visitorId))
    .orderBy(approval.promiseId, desc(approval.version))
    .as('latest_approval');

  const latestJob = tx
    .selectDistinctOn([job.promiseId])
    .from(job)
    .where(eq(job.visitorId, visitorId))
    .orderBy(job.promiseId, desc(job.createdAt))
    .as('latest_job');

  const rows = await tx
    .select()
    .from(bidPromise)
    .leftJoin(latestApproval, eq(latestApproval.promiseId, bidPromise.id))
    .leftJoin(draft, eq(draft.promiseId, bidPromise.id))
    .leftJoin(latestJob, eq(latestJob.promiseId, bidPromise.id))
    .where(and(eq(bidPromise.visitorId, visitorId), eq(bidPromise.bidId, bidId)))
    .orderBy(asc(bidPromise.position));

  return rows.map((row) => ({
    id: row.bid_promise.id,
    key: row.bid_promise.key,
    title: row.bid_promise.title,
    outline: row.bid_promise.outline,
    approval: row.latest_approval,
    draft: row.draft,
    job: isAfter(row.latest_job, [row.latest_approval?.approvedAt, draftedAt])
      ? row.latest_job
      : null,
  }));
}

function isAfter(
  latestJob: { createdAt: Date } | null,
  times: readonly (Date | null | undefined)[],
): boolean {
  return latestJob !== null && times.every((time) => !time || latestJob.createdAt > time);
}
