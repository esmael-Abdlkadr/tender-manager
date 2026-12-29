import { and, between, desc, eq, lt, type SQL } from 'drizzle-orm';
import { z } from 'zod';
import type { Transaction } from '../db/database.js';
import { contractSearch } from '../db/schema.js';
import { type AwardedContracts, type AwardedSearch, contractSchema } from './contracts-finder.js';
import { addDays, readToday } from './period.js';

export type ReadContracts = AwardedContracts & { readAt: Date };

const mostDaysOld = 14;

export async function findSavedSearch(
  tx: Transaction,
  search: AwardedSearch,
): Promise<ReadContracts | null> {
  const [row] = await tx
    .select()
    .from(contractSearch)
    .where(isAlmost(search))
    .orderBy(desc(contractSearch.readAt))
    .limit(1);
  return row
    ? {
        contracts: z.array(contractSchema).parse(row.contracts),
        total: row.total,
        readAt: row.readAt,
      }
    : null;
}

export async function saveSearch(
  tx: Transaction,
  search: AwardedSearch,
  { contracts, readAt, total }: ReadContracts,
): Promise<void> {
  const { keyword, maximumPounds, since, until } = toKey(search);
  await tx
    .insert(contractSearch)
    .values({ keyword, maximumPounds, since, until, contracts, readAt, total })
    .onConflictDoUpdate({
      target: [
        contractSearch.keyword,
        contractSearch.maximumPounds,
        contractSearch.since,
        contractSearch.until,
      ],
      set: { contracts, readAt, total },
    });
  await tx.delete(contractSearch).where(and(isAlmost(search), lt(contractSearch.readAt, readAt)));
}

function isAlmost(search: AwardedSearch): SQL | undefined {
  const { keyword, maximumPounds, since, until } = toKey(search);
  return and(
    eq(contractSearch.keyword, keyword),
    eq(contractSearch.maximumPounds, maximumPounds),
    between(contractSearch.since, addDays(since, -mostDaysOld), since),
    between(contractSearch.until, addDays(until, -mostDaysOld), until),
  );
}

function toKey({ keyword, maximumPounds = 0, since, until = readToday() }: AwardedSearch) {
  return { keyword, maximumPounds, since, until };
}
