import type { FollowUp } from '@tender/contract';
import type { HelperQuestionRow } from './helpers.queries.js';

const dayMs = 24 * 3_600_000;
const firstPauseMs = 2 * dayMs;
const timeForAnotherWayMs = 3 * dayMs;

type WaitingQuestion = Pick<HelperQuestionRow, 'helper' | 'askedAt' | 'remindedAt'>;

export function planFollowUp(question: WaitingQuestion, closesAt: Date): FollowUp {
  const askedAt = question.askedAt.getTime();
  const giveUpAt = Math.max(closesAt.getTime() - timeForAnotherWayMs, askedAt + dayMs);
  const askAgainAt = findNextReminder(question);
  return question.helper === 'team' && askAgainAt < giveUpAt
    ? { kind: 'askAgain', at: new Date(askAgainAt).toISOString() }
    : { kind: 'giveUp', at: new Date(giveUpAt).toISOString() };
}

function findNextReminder({ askedAt, remindedAt }: WaitingQuestion): number {
  if (!remindedAt) {
    return askedAt.getTime() + firstPauseMs;
  }
  const waited = remindedAt.getTime() - askedAt.getTime();
  return remindedAt.getTime() + 2 * waited;
}
