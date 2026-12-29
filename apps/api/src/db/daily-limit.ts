import { lt, sql } from 'drizzle-orm';
import type { Transaction } from './database.js';
import type { aiUsage, emailUsage } from './schema.js';

export type DailyLimit = { spender: number; app: number };

const dayAtGoogle = sql`(now() at time zone 'America/Los_Angeles')::date`;

export async function takeOneOfToday(
  tx: Transaction,
  usage: typeof aiUsage | typeof emailUsage,
  spender: string,
  limit: DailyLimit,
  suffix = '',
): Promise<boolean> {
  return (
    (await count(tx, usage, `${spender}${suffix}`, limit.spender)) &&
    count(tx, usage, `app${suffix}`, limit.app)
  );
}

async function count(
  tx: Transaction,
  usage: typeof aiUsage | typeof emailUsage,
  spender: string,
  limit: number,
): Promise<boolean> {
  const { rowCount } = await tx
    .insert(usage)
    .values({ day: dayAtGoogle, spender, calls: 1 })
    .onConflictDoUpdate({
      target: [usage.day, usage.spender],
      set: { calls: sql`${usage.calls} + 1` },
      setWhere: lt(usage.calls, limit),
    });
  return rowCount === 1;
}
