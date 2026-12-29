import type { Bid, BidPromise } from '@tender/contract';
import type { PromiseStatus } from '@tender/engine';

export type AnswerStatus = PromiseStatus['kind'] | 'notWritten';

export function isAtFirstDraft({ firstDraft, rules }: Pick<Bid, 'firstDraft' | 'rules'>): boolean {
  return firstDraft !== null && rules.every(({ before }) => before === null);
}

export function isFirstDraftOpen({ promises }: Pick<Bid, 'promises'>): boolean {
  return promises.some(isUnanswered);
}

export function readHeading(promise: BidPromise): string {
  return isUnanswered(promise) ? (promise.question ?? promise.title) : promise.title;
}

export function readAnswerStatus({ draft, status, wording }: BidPromise): AnswerStatus {
  return (draft ?? wording).sentence === '' ? 'notWritten' : status.kind;
}

function isUnanswered({ approvalVersion }: BidPromise): boolean {
  return approvalVersion === 0;
}
