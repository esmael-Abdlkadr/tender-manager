import { and, desc, eq, sql } from 'drizzle-orm';
import type { Transaction } from '../db/database.js';
import { proofRequest } from '../db/schema.js';
import { type VisitorId, visitorIdSchema } from '../visitors/visitor-id.js';

export type ProofRequestRow = typeof proofRequest.$inferSelect;

export async function findProofRequest(
  tx: Transaction,
  visitorId: VisitorId,
): Promise<ProofRequestRow | null> {
  const [row] = await tx
    .select()
    .from(proofRequest)
    .where(eq(proofRequest.visitorId, visitorId))
    .orderBy(desc(proofRequest.askedAt))
    .limit(1);
  return row ?? null;
}

export async function insertProofRequest(tx: Transaction, visitorId: VisitorId): Promise<string> {
  const id = crypto.randomUUID();
  await tx.insert(proofRequest).values({ id, visitorId });
  return id;
}

export async function saveProofReminder(
  tx: Transaction,
  visitorId: VisitorId,
  requestId: string,
): Promise<void> {
  await tx
    .update(proofRequest)
    .set({ remindedAt: sql`now()` })
    .where(and(eq(proofRequest.visitorId, visitorId), eq(proofRequest.id, requestId)));
}

export async function findProofRequestOwner(
  tx: Transaction,
  requestId: string,
): Promise<VisitorId | null> {
  const { rows } = await tx.execute<{ visitorId: string | null }>(
    sql`select find_proof_request_owner(${requestId}) as "visitorId"`,
  );
  return visitorIdSchema.nullable().parse(rows[0]?.visitorId ?? null);
}
