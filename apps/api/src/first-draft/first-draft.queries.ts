import { randomUUID } from 'node:crypto';
import type { FirstDraft } from '@tender/contract';
import { and, eq, sql } from 'drizzle-orm';
import type { Transaction } from '../db/database.js';
import { firstDraft } from '../db/schema.js';
import type { VisitorId } from '../visitors/visitor-id.js';

export type SavedFirstDraft = FirstDraft & { id: string; touchedAt: Date };

const isSilent = sql<boolean>`(
  ${firstDraft.state} not in ('done', 'failed')
  and ${firstDraft.touchedAt} < now() - interval '150 seconds'
)`;

export async function findFirstDraft(
  tx: Transaction,
  visitorId: VisitorId,
  bidId: string,
): Promise<SavedFirstDraft | null> {
  const [row] = await tx
    .select({
      id: firstDraft.id,
      state: firstDraft.state,
      failure: firstDraft.failure,
      touchedAt: firstDraft.touchedAt,
      isSilent,
    })
    .from(firstDraft)
    .where(and(eq(firstDraft.visitorId, visitorId), eq(firstDraft.bidId, bidId)));
  if (!row) {
    return null;
  }
  const { isSilent: hasStopped, ...saved } = row;
  return hasStopped ? { ...saved, state: 'failed', failure: 'noAnswer' } : saved;
}

export async function startFirstDraft(
  tx: Transaction,
  visitorId: VisitorId,
  bidId: string,
): Promise<string> {
  const id = randomUUID();
  await tx
    .insert(firstDraft)
    .values({ id, visitorId, bidId })
    .onConflictDoUpdate({
      target: firstDraft.bidId,
      set: { id, state: 'writing', failure: null, touchedAt: sql`now()` },
    });
  return id;
}

export async function updateFirstDraft(
  tx: Transaction,
  visitorId: VisitorId,
  id: string,
  change: FirstDraft,
): Promise<void> {
  await tx
    .update(firstDraft)
    .set({ ...change, touchedAt: sql`now()` })
    .where(and(eq(firstDraft.visitorId, visitorId), eq(firstDraft.id, id)));
}
