import type { ApprovalRequest } from '@tender/contract';
import {
  promiseStatus,
  type PromiseStatus,
  type SourceVersions,
  withCurrentVersions,
  type Wording,
} from '@tender/engine';
import type { SavedBid, SavedPromise } from './bids.queries.js';
import { currentWording, readSources } from './saved-bid.js';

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
  const { checks, sourceVersions } = promise.draft ?? currentWording(promise);
  const wording = withCurrentVersions(
    { sentence: request.sentence, checks, sourceVersions },
    sources,
  );

  if (
    request.approvalVersion !== approvalVersion ||
    !hasSeen(request.sourceVersions, wording.sourceVersions)
  ) {
    return { kind: 'tooLate' };
  }

  const status = promiseStatus({ wording, isApproved: true }, sources, saved.notice.publishedAt);
  return status.kind === 'safe'
    ? { kind: 'approved', version: approvalVersion + 1, wording }
    : { kind: 'notSafe', status };
}

function hasSeen(seen: SourceVersions, current: SourceVersions): boolean {
  return Object.entries(current).every(([sourceId, version]) => seen[sourceId] === version);
}
