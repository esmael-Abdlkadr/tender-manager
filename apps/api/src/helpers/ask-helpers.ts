import type { Bid } from '@tender/contract';
import type { Value } from '@tender/engine';
import { type ChangeRequest, writeBuyerRequest, writeTeamRequest } from '@tender/text';
import type { SavedBid } from '../bids/bids.queries.js';
import { toBid } from '../bids/saved-bid.js';
import type { Transaction } from '../db/database.js';
import { insertRequestEmail } from '../emails/emails.queries.js';
import type { VisitorId } from '../visitors/visitor-id.js';
import { type HelperQuestionRow, insertQuestions, type NewQuestion } from './helpers.queries.js';

export async function askHelpers(
  tx: Transaction,
  visitorId: VisitorId,
  saved: SavedBid,
  questions: readonly NewQuestion[],
  appUrl: string,
  because: string | null = null,
): Promise<void> {
  const bid = toBid(saved);
  for (const question of await insertQuestions(tx, visitorId, saved.id, questions)) {
    const request = toRequest(bid, question, appUrl);
    const text =
      question.helper === 'team'
        ? writeTeamRequest({ ...request, because })
        : writeBuyerRequest(request);
    await insertRequestEmail(tx, visitorId, bid.id, question.helper, text);
  }
}

export function toRequest(
  bid: Bid,
  { id, sourceId, title, value }: HelperQuestionRow,
  appUrl: string,
): ChangeRequest {
  return {
    tender: bid.title,
    noticeId: bid.notice.id,
    title,
    before: findValueNow(bid, sourceId),
    value,
    answerUrl: new URL(`/answer/${id}`, appUrl).href,
  };
}

export function findValueNow({ facts, rules }: Bid, sourceId: string): Value | null {
  return [...rules, ...facts].find(({ id }) => id === sourceId)?.value ?? null;
}
