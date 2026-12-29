import type { PromiseStatus } from './promise-status.js';
import type { SourceId } from './sources.js';
import { sourcesOf, type Wording } from './wording.js';

export type CheckedPromise = {
  id: string;
  wording: Wording;
  status: PromiseStatus;
};

export type BidReadiness = {
  isReady: boolean;
  openPromises: readonly string[];
  unansweredRules: readonly SourceId[];
};

export function bidReadiness(
  promises: readonly CheckedPromise[],
  ruleIds: readonly SourceId[],
): BidReadiness {
  const answered = new Set(promises.flatMap(({ wording }) => sourcesOf(wording)));
  const openPromises = promises.filter(({ status }) => status.kind !== 'safe').map(({ id }) => id);
  const unansweredRules = ruleIds.filter((ruleId) => !answered.has(ruleId));

  return {
    isReady: openPromises.length === 0 && unansweredRules.length === 0,
    openPromises,
    unansweredRules,
  };
}
