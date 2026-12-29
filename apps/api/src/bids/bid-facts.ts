import type { Fact } from '@tender/contract';
import { and, desc, eq } from 'drizzle-orm';
import { listFacts } from '../company/company.queries.js';
import type { Transaction } from '../db/database.js';
import { bidFactVersion } from '../db/schema.js';
import type { VisitorId } from '../visitors/visitor-id.js';

const factsOfTheExample = new Set(['price', 'lowest-price', 'function-list']);

export async function listBidFacts(
  tx: Transaction,
  visitorId: VisitorId,
  bidId: string,
): Promise<{ facts: Fact[]; ownFactIds: string[] }> {
  const company = await listFacts(tx, visitorId);
  const own = await listOwnFacts(tx, visitorId, bidId);
  const ownFactIds = own.map(({ id }) => id);
  const shared = ownFactIds.includes('price')
    ? company.filter(({ id }) => !factsOfTheExample.has(id))
    : company;
  return { facts: [...shared, ...own], ownFactIds };
}

export async function insertOwnFact(
  tx: Transaction,
  visitorId: VisitorId,
  bidId: string,
  { id: factId, title, value, version }: Fact,
): Promise<void> {
  await tx.insert(bidFactVersion).values({ visitorId, bidId, factId, title, value, version });
}

async function listOwnFacts(tx: Transaction, visitorId: VisitorId, bidId: string): Promise<Fact[]> {
  const rows = await tx
    .selectDistinctOn([bidFactVersion.factId], {
      id: bidFactVersion.factId,
      title: bidFactVersion.title,
      version: bidFactVersion.version,
      value: bidFactVersion.value,
    })
    .from(bidFactVersion)
    .where(and(eq(bidFactVersion.visitorId, visitorId), eq(bidFactVersion.bidId, bidId)))
    .orderBy(bidFactVersion.factId, desc(bidFactVersion.version));
  return rows.map((row) => ({ ...row, isPrivate: false }));
}
