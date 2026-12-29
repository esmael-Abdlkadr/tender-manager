import type { ApprovalRequest, FirstAnswer, Rule } from '@tender/contract';
import {
  canStart,
  promiseStatus,
  type PromiseStatus,
  reword,
  type SourceVersions,
  withCurrentVersions,
  type Wording,
} from '@tender/engine';
import type { SavedBid, SavedPromise } from './bids.queries.js';
import { currentWording, readSources } from './bid-sources.js';
import { toBid } from './saved-bid.js';

export type ApprovalDecision =
  | { kind: 'approved'; version: number; wording: Wording }
  | { kind: 'tooLate' }
  | { kind: 'notSafe'; status: PromiseStatus };

export function decideApproval(
  saved: SavedBid,
  promise: SavedPromise,
  request: ApprovalRequest,
): ApprovalDecision {
  const sources = readSources(saved);
  const approvalVersion = promise.approval?.version ?? 0;
  const { draft } = promise;
  const wording = reword(
    draft ?? currentWording(promise),
    request.sentence,
    sources,
    saved.notice.publishedAt,
  );

  if (
    request.round !== saved.round ||
    request.approvalVersion !== approvalVersion ||
    request.draftAnsweredAt !== (draft?.answeredAt.toISOString() ?? null) ||
    !hasSeen(request.sourceVersions, wording.sourceVersions)
  ) {
    return { kind: 'tooLate' };
  }

  const status = promiseStatus({ wording, isApproved: true }, sources, saved.notice.publishedAt);
  return status.kind === 'safe'
    ? { kind: 'approved', version: approvalVersion + 1, wording }
    : { kind: 'notSafe', status };
}

export function decideFirstAnswer(
  saved: SavedBid,
  { id: ruleId, version }: Rule,
  answer: FirstAnswer,
): ApprovalDecision {
  const { unansweredRules } = toBid(saved).readiness;
  const sources = readSources(saved);
  const wording = withCurrentVersions(
    { sentence: answer.sentence, checks: [], sourceVersions: { [ruleId]: version } },
    sources,
  );
  if (
    !unansweredRules.includes(ruleId) ||
    !hasSeen(answer.sourceVersions, wording.sourceVersions)
  ) {
    return { kind: 'tooLate' };
  }

  const status = promiseStatus({ wording, isApproved: true }, sources, saved.notice.publishedAt);
  return canStart(status) ? { kind: 'approved', version: 1, wording } : { kind: 'notSafe', status };
}

function hasSeen(seen: SourceVersions, current: SourceVersions): boolean {
  return Object.entries(current).every(([sourceId, version]) => seen[sourceId] === version);
}
