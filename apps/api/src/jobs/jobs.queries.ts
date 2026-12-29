import type { Job } from '@tender/contract';
import { and, eq, inArray, lt, notInArray, sql } from 'drizzle-orm';
import type { Transaction } from '../db/database.js';
import { bidPromise, job } from '../db/schema.js';
import type { VisitorId } from '../visitors/visitor-id.js';

export type SavedJob = Job & { promiseId: string; bidId: string; tries: number };

const isOpen = notInArray(job.state, ['done', 'failed']);

export async function insertJob(
  tx: Transaction,
  visitorId: VisitorId,
  promiseId: string,
): Promise<string | null> {
  const [row] = await tx
    .insert(job)
    .values({ visitorId, promiseId })
    .onConflictDoNothing()
    .returning({ id: job.id });
  return row?.id ?? null;
}

export async function findJob(
  tx: Transaction,
  visitorId: VisitorId,
  jobId: string,
): Promise<SavedJob | null> {
  const [row] = await selectJobs(tx).where(and(eq(job.visitorId, visitorId), eq(job.id, jobId)));
  return row ?? null;
}

export async function findOpenJob(
  tx: Transaction,
  visitorId: VisitorId,
  promiseId: string,
): Promise<SavedJob | null> {
  const [row] = await selectJobs(tx).where(
    and(eq(job.visitorId, visitorId), eq(job.promiseId, promiseId), isOpen),
  );
  return row ?? null;
}

export async function updateJob(
  tx: Transaction,
  visitorId: VisitorId,
  jobId: string,
  change: Pick<Job, 'state' | 'failure'>,
): Promise<void> {
  await tx
    .update(job)
    .set({ ...change, touchedAt: sql`now()` })
    .where(and(eq(job.visitorId, visitorId), eq(job.id, jobId), isOpen));
}

export async function closeOpenJobs(
  tx: Transaction,
  visitorId: VisitorId,
  bidId: string,
): Promise<void> {
  const promiseIds = tx
    .select({ id: bidPromise.id })
    .from(bidPromise)
    .where(and(eq(bidPromise.visitorId, visitorId), eq(bidPromise.bidId, bidId)));
  await tx
    .update(job)
    .set({ state: 'failed', failure: 'tooLate', touchedAt: sql`now()` })
    .where(and(eq(job.visitorId, visitorId), inArray(job.promiseId, promiseIds), isOpen));
}

export async function takeSilentJob(
  tx: Transaction,
  visitorId: VisitorId,
  jobId: string,
): Promise<boolean> {
  const { rowCount } = await tx
    .update(job)
    .set({ tries: sql`${job.tries} + 1`, touchedAt: sql`now()` })
    .where(
      and(
        eq(job.visitorId, visitorId),
        eq(job.id, jobId),
        isOpen,
        lt(job.touchedAt, sql`now() - interval '150 seconds'`),
      ),
    );
  return rowCount === 1;
}

function selectJobs(tx: Transaction) {
  return tx
    .select({
      id: job.id,
      state: job.state,
      failure: job.failure,
      tries: job.tries,
      promiseId: job.promiseId,
      bidId: bidPromise.bidId,
    })
    .from(job)
    .innerJoin(bidPromise, eq(bidPromise.id, job.promiseId));
}
