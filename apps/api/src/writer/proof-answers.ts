import { type AskAi, quickly } from '../ai/ai.service.js';
import type { SavedBid, SavedPromise } from '../bids/bids.queries.js';
import { type AnswersResult, checkAnswers, toAnswersInput } from '../first-draft/draft-answers.js';
import { useProofs } from './use-proofs.js';

export function proofIdOf({ key }: Pick<SavedPromise, 'key'>): string {
  return `proof-${key}`;
}

export function hasProof({ facts }: SavedBid, promise: SavedPromise): boolean {
  return facts.some(({ id }) => id === proofIdOf(promise));
}

export function findUnusedProofs(saved: SavedBid): SavedPromise[] {
  return saved.promises.filter(
    (promise) =>
      promise.approval === null &&
      hasProof(saved, promise) &&
      !promise.draft?.sentence.includes(`{${proofIdOf(promise)}}`),
  );
}

export async function writeWithProofs(
  ask: AskAi,
  saved: SavedBid,
  promises: readonly SavedPromise[],
): Promise<AnswersResult> {
  const askQuickly = quickly(ask);
  const written = await askQuickly(useProofs, {
    ...toAnswersInput(saved, promises),
    newProofs: promises.map((promise) => ({
      questionId: promise.key,
      proofId: proofIdOf(promise),
      oldAnswer: promise.draft?.sentence ?? null,
    })),
  });
  return written.kind === 'answered' ? checkAnswers(askQuickly, saved, promises, written) : written;
}
