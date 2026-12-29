import { eq } from 'drizzle-orm';
import type { Transaction } from '../db/database.js';
import { visitor } from '../db/schema.js';
import type { VisitorId } from './visitor-id.js';

export type VisitorRow = typeof visitor.$inferSelect;

export async function findVisitor(
  tx: Transaction,
  visitorId: VisitorId,
): Promise<VisitorRow | undefined> {
  const [row] = await tx.select().from(visitor).where(eq(visitor.id, visitorId));
  return row;
}

export async function insertVisitor(tx: Transaction, visitorId: VisitorId): Promise<VisitorRow> {
  const [row] = await tx.insert(visitor).values({ id: visitorId }).returning();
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
