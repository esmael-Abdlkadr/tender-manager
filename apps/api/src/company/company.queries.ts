import type { Fact } from '@tender/contract';
import { desc, eq } from 'drizzle-orm';
import type { Transaction } from '../db/database.js';
import { factVersion } from '../db/schema.js';
import type { VisitorId } from '../visitors/visitor-id.js';

export function listFacts(tx: Transaction, visitorId: VisitorId): Promise<Fact[]> {
  return tx
    .selectDistinctOn([factVersion.factId], {
      id: factVersion.factId,
      title: factVersion.title,
      version: factVersion.version,
      value: factVersion.value,
      isPrivate: factVersion.isPrivate,
    })
    .from(factVersion)
    .where(eq(factVersion.visitorId, visitorId))
    .orderBy(factVersion.factId, desc(factVersion.version));
}

export async function insertFacts(
  tx: Transaction,
  visitorId: VisitorId,
  facts: readonly Fact[],
): Promise<void> {
  await tx
    .insert(factVersion)
    .values(facts.map(({ id, ...fact }) => ({ ...fact, factId: id, visitorId })));
}

export async function deleteFacts(tx: Transaction, visitorId: VisitorId): Promise<void> {
  await tx.delete(factVersion).where(eq(factVersion.visitorId, visitorId));
}
