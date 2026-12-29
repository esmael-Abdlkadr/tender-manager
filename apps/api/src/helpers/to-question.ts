import type { HelperQuestion } from '@tender/contract';
import type { HelperQuestionRow } from './helpers.queries.js';

export function toQuestion(row: HelperQuestionRow): HelperQuestion {
  const { answer, askedAt, gaveUpAt, helper, id, isAgreed, offer, sourceId, title, value } = row;
  return {
    id,
    helper,
    sourceId,
    title,
    value,
    isAgreed,
    offer,
    answer,
    askedAt: askedAt.toISOString(),
    hasNoAnswer: gaveUpAt !== null,
  };
}
