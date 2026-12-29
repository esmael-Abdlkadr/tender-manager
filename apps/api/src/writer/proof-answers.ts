import { reword } from '@tender/engine';
import { toPlainText } from '@tender/text';
import { type AskAi, quickly } from '../ai/ai.service.js';
import { currentWording, readSources, readTitledSources } from '../bids/bid-sources.js';
import type { PromiseDraft, SavedBid, SavedPromise } from '../bids/bids.queries.js';
import {
  type AnswersResult,
  checkAnswers,
  splitText,
  toAnswersInput,
} from '../first-draft/draft-answers.js';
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
  if (written.kind !== 'answered') {
    return written;
  }
  const checked = await checkAnswers(askQuickly, saved, promises, written);
  return checked.kind === 'written'
    ? { ...checked, drafts: checked.drafts.map((draft) => keepProven(saved, draft)) }
    : checked;
}

function keepProven(saved: SavedBid, draft: PromiseDraft): PromiseDraft {
  const promise = saved.promises.find(({ id }) => id === draft.promiseId);
  if (!promise || draft.unproven.length === 0) {
    return draft;
  }
  const sources = readTitledSources(saved);
  const isProven = (sentence: string) => {
    const words = toPlainText(sentence, sources);
    return !draft.unproven.some((claim) => words.includes(claim));
  };
  const place = `{${proofIdOf(promise)}}`;
  const sentence = draft.sentence
    .split(place)
    .map((part) => splitText(part).filter(isProven).join(' '))
    .join(` ${place} `)
    .trim();
  const words = toPlainText(sentence, sources);
  return {
    ...draft,
    ...reword(currentWording(promise), sentence, readSources(saved), saved.notice.publishedAt),
    unproven: draft.unproven.filter((claim) => words.includes(claim)),
  };
}
