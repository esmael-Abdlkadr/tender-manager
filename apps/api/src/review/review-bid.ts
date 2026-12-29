import { formatValue, toPlainText } from '@tender/text';
import type { AiFailure, AskAi } from '../ai/ai.service.js';
import { readTitledSources } from '../bids/bid-sources.js';
import type { PromiseDraft, SavedBid, SavedPromise } from '../bids/bids.queries.js';
import { checkAnswers, toAnswersInput } from '../first-draft/draft-answers.js';
import type { NewObjection } from '../helpers/helpers.queries.js';
import { answeredRules, publicFacts } from '../writer/sentence-input.js';
import { findObjections, type FoundObjection, type ObjectionsInput } from './find-objections.js';
import { fixAnswers } from './fix-answers.js';

export type BidReview =
  { kind: 'reviewed'; objections: NewObjection[]; drafts: PromiseDraft[] } | AiFailure;

const comparedByCode: ReadonlySet<string> = new Set(['price', 'start', 'deadline']);

type DraftedPromise = SavedPromise & { draft: PromiseDraft };

export async function reviewBid(ask: AskAi, saved: SavedBid): Promise<BidReview> {
  const promises = findReviewable(saved);
  const review = await ask(findObjections, toObjectionsInput(saved, promises));
  if (review.kind !== 'answered') {
    return review;
  }
  const { objections } = review.answer;
  const drafts = await writeBetter(ask, saved, promises, objections);
  const fixedIds = new Set(drafts.map(({ promiseId }) => promiseId));

  return {
    kind: 'reviewed',
    drafts,
    objections: objections.flatMap(({ canFixWithFacts, questionId, quote, reason }) => {
      const promise = promises.find(({ key }) => key === questionId);
      return promise
        ? [
            {
              promiseId: promise.id,
              reason,
              quote,
              isFixed: canFixWithFacts && fixedIds.has(promise.id),
            },
          ]
        : [];
    }),
  };
}

export function findDrafted({ promises }: SavedBid): DraftedPromise[] {
  return promises.filter(
    (promise): promise is DraftedPromise => promise.approval === null && promise.draft !== null,
  );
}

export function findReviewable(saved: SavedBid): DraftedPromise[] {
  return findDrafted(saved).filter(({ key }) => !comparedByCode.has(key));
}

async function writeBetter(
  ask: AskAi,
  saved: SavedBid,
  promises: readonly DraftedPromise[],
  objections: readonly FoundObjection[],
): Promise<PromiseDraft[]> {
  const fixable = objections.filter(({ canFixWithFacts }) => canFixWithFacts);
  const weak = promises.filter(({ key }) => fixable.some(({ questionId }) => questionId === key));
  if (weak.length === 0) {
    return [];
  }
  const written = await ask(fixAnswers, {
    ...toAnswersInput(saved, weak),
    weakAnswers: weak.map(({ draft, key }) => ({
      questionId: key,
      answer: draft.sentence,
      reasons: fixable.filter(({ questionId }) => questionId === key).map(({ reason }) => reason),
    })),
  });
  if (written.kind !== 'answered') {
    return [];
  }
  const checked = await checkAnswers(ask, saved, weak, written);
  return checked.kind === 'written'
    ? checked.drafts.filter(({ unproven }) => unproven.length === 0)
    : [];
}

function toObjectionsInput(saved: SavedBid, promises: readonly DraftedPromise[]): ObjectionsInput {
  const sources = readTitledSources(saved);
  return {
    tender: saved.tender.title,
    questions: promises.map((promise) => ({
      id: promise.key,
      question: promise.outline?.question ?? promise.title,
      buyerWords: answeredRules(saved, promise).flatMap(({ quotes, title, value }) => [
        `${title}: ${formatValue(value)}`,
        ...quotes.map(({ text }) => text),
      ]),
      answer: toPlainText(promise.draft.sentence, sources),
    })),
    facts: publicFacts(saved).map(({ title, value }) => ({ title, value: formatValue(value) })),
  };
}
