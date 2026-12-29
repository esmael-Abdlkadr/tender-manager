import { findAnswer } from '../ai/ai.queries.js';
import type { AskAi } from '../ai/ai.service.js';
import { type SavedBid, saveDrafts, type SavedPromise } from '../bids/bids.queries.js';
import { toBid } from '../bids/saved-bid.js';
import type { Transaction } from '../db/database.js';
import type { VisitorId } from '../visitors/visitor-id.js';
import { writeDraft } from './sentence-draft.js';

export async function useSavedAnswers(
  tx: Transaction,
  visitorId: VisitorId,
  saved: SavedBid,
): Promise<void> {
  const askSaved: AskAi = async (task, input) => {
    const answer = await findAnswer(tx, task, input);
    return answer ? { kind: 'answered', isSaved: true, ...answer } : { kind: 'notConnected' };
  };

  for (const promise of findOpenPromises(saved)) {
    const result = await writeDraft(askSaved, saved, promise);
    if (result.kind === 'written') {
      await saveDrafts(tx, visitorId, [result.draft]);
    }
  }
}

export function findOpenPromises(saved: SavedBid): SavedPromise[] {
  const { openPromises } = toBid(saved).readiness;
  return saved.promises.filter(({ key }) => openPromises.includes(key));
}
