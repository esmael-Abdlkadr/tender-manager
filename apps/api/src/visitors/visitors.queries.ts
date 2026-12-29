import { demoTender } from '@tender/demo';
import { and, eq } from 'drizzle-orm';
import type { Transaction } from '../db/database.js';
import { bid, notice, visitor } from '../db/schema.js';
import type { VisitorId } from './visitor-id.js';

export async function findVisitor(
  tx: Transaction,
  visitorId: VisitorId,
): Promise<{ bidId: string; startedAt: Date } | null> {
  const [row] = await tx
    .select({ bidId: bid.id, startedAt: visitor.startedAt })
    .from(visitor)
    .innerJoin(bid, eq(bid.visitorId, visitor.id))
    .innerJoin(notice, eq(notice.id, bid.noticeId))
    .where(and(eq(visitor.id, visitorId), eq(notice.tenderId, demoTender.id)));
  return row ?? null;
}

export async function insertVisitor(
  tx: Transaction,
  visitorId: VisitorId,
): Promise<{ startedAt: Date }> {
  const [row] = await tx
    .insert(visitor)
    .values({ id: visitorId })
    .returning({ startedAt: visitor.startedAt });
  if (!row) {
    throw new Error('The new visitor was not returned');
  }
  return row;
}

export async function lockVisitor(tx: Transaction, visitorId: VisitorId): Promise<boolean> {
  const rows = await tx
    .select({ id: visitor.id })
    .from(visitor)
    .where(eq(visitor.id, visitorId))
    .for('update');
  return rows.length === 1;
}
