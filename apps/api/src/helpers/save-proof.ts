import { toPlainText } from '@tender/text';
import { insertOwnFact } from '../bids/bid-facts.js';
import { readTitledSources } from '../bids/bid-sources.js';
import type { SavedBid, SavedPromise } from '../bids/bids.queries.js';
import type { Transaction } from '../db/database.js';
import type { VisitorId } from '../visitors/visitor-id.js';
import { proofIdOf } from '../writer/proof-answers.js';
import { fixObjections } from './helpers.queries.js';

export async function saveProof(
  tx: Transaction,
  visitorId: VisitorId,
  saved: SavedBid,
  promise: SavedPromise,
  words: string,
): Promise<void> {
  const id = proofIdOf(promise);
  const old = saved.facts.find((fact) => fact.id === id);
  await insertOwnFact(tx, visitorId, saved.id, {
    id,
    title: `Our proof: ${toPlainText(promise.title, readTitledSources(saved))}`,
    version: (old?.version ?? 0) + 1,
    value: { kind: 'text', text: toFullSentence(words) },
    isPrivate: false,
  });
  await fixObjections(tx, visitorId, promise.id);
}

function toFullSentence(words: string): string {
  return /[.!?]$/.test(words) ? words : `${words}.`;
}
