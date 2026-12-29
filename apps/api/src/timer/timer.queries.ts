import { sql } from 'drizzle-orm';
import type { Transaction } from '../db/database.js';

export async function deleteExpiredUploads(tx: Transaction): Promise<number> {
  const { rows } = await tx.execute<{ deleted: number }>(
    sql`select delete_expired_uploads() as deleted`,
  );
  return rows[0]?.deleted ?? 0;
}
