import { and, eq, gt, inArray, min } from 'drizzle-orm';
import type { Transaction } from '../db/database.js';
import { approval, bidPromise, factVersion, job } from '../db/schema.js';
import type { VisitorId } from '../visitors/visitor-id.js';

export type FactVersionRow = typeof factVersion.$inferSelect;

export function listFactVersions(tx: Transaction, visitorId: VisitorId): Promise<FactVersionRow[]> {
  return tx.select().from(factVersion).where(eq(factVersion.visitorId, visitorId));
}

export function listNewApprovals(tx: Transaction, visitorId: VisitorId, bidId: string) {
  const bidStart = tx
    .select({ at: min(approval.approvedAt) })
    .from(approval)
    .innerJoin(bidPromise, eq(bidPromise.id, approval.promiseId))
    .where(eq(bidPromise.bidId, bidId));

  return tx
    .select({
      promiseId: approval.promiseId,
      version: approval.version,
      title: bidPromise.title,
      sentence: approval.sentence,
      sourceVersions: approval.sourceVersions,
      approvedAt: approval.approvedAt,
    })
    .from(approval)
    .innerJoin(bidPromise, eq(bidPromise.id, approval.promiseId))
    .where(
      and(
        eq(approval.visitorId, visitorId),
        eq(bidPromise.bidId, bidId),
        gt(approval.approvedAt, bidStart),
      ),
    );
}

export function listFinishedJobs(tx: Transaction, visitorId: VisitorId, bidId: string) {
  return tx
    .select({
      id: job.id,
      title: bidPromise.title,
      state: job.state,
      finishedAt: job.touchedAt,
    })
    .from(job)
    .innerJoin(bidPromise, eq(bidPromise.id, job.promiseId))
    .where(
      and(
        eq(job.visitorId, visitorId),
        eq(bidPromise.bidId, bidId),
        inArray(job.state, ['done', 'failed']),
      ),
    );
}
