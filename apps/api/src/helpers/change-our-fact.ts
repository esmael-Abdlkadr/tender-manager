import type { Fact } from '@tender/contract';
import { sourcesOfCheck, type Value } from '@tender/engine';
import { approveAgain } from '../bids/approve-again.js';
import { insertOwnFact } from '../bids/bid-facts.js';
import { currentWording } from '../bids/bid-sources.js';
import { readOpenBids, type SavedBid, type SavedPromise } from '../bids/bids.queries.js';
import { toBid } from '../bids/saved-bid.js';
import { saves } from '../bids/shared-rescue.js';
import { listFacts } from '../company/company.queries.js';
import { saveCompanyFact } from '../company/save-fact.js';
import type { Transaction } from '../db/database.js';
import type { VisitorId } from '../visitors/visitor-id.js';

export async function changeOurFact(
  tx: Transaction,
  visitorId: VisitorId,
  saved: SavedBid,
  factId: string,
  value: Value,
  appUrl: string,
): Promise<void> {
  if (saved.ownFactIds.includes(factId)) {
    const own = saved.facts.find(({ id }) => id === factId);
    if (own) {
      await insertOwnFact(tx, visitorId, saved.id, withValue(own, value));
    }
    return;
  }
  const fact = (await listFacts(tx, visitorId)).find(({ id }) => id === factId);
  if (fact) {
    const move = { kind: 'change', by: 'team', sourceId: factId, title: fact.title } as const;
    const others = (await readOpenBids(tx, visitorId)).filter((other) =>
      saves([{ ...move, before: fact.value, after: value }], saved, other),
    );
    await saveCompanyFact(tx, visitorId, fact, withValue(fact, value), appUrl);
    for (const other of others) {
      const broken = new Set(findBroken(other));
      await approveAgain(tx, visitorId, other.id, ({ key }) => broken.has(key));
    }
  }
}

export function findBroken(saved: SavedBid): string[] {
  return toBid(saved)
    .promises.filter(({ status }) => status.kind === 'broken')
    .map(({ id }) => id);
}

export function usesSource(promise: SavedPromise, sourceId: string): boolean {
  return currentWording(promise).checks.some((check) => sourcesOfCheck(check).includes(sourceId));
}

function withValue(fact: Fact, value: Value): Fact {
  return { ...fact, value, version: fact.version + 1 };
}
