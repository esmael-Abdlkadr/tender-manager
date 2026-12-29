import { type Check, runCheck } from './check.js';
import type { SourceId, Sources } from './sources.js';

export type Approval = {
  promiseVersion: number;
  sourceVersions: ReadonlyMap<SourceId, number>;
};

export type BidPromise = {
  id: string;
  version: number;
  uses: readonly SourceId[];
  checks: readonly Check[];
  approval: Approval | null;
};

export type Reason =
  | { kind: 'checkFailed'; check: Check }
  | { kind: 'sourceMissing'; sourceId: SourceId }
  | { kind: 'sourceChanged'; sourceId: SourceId }
  | { kind: 'notApproved' }
  | { kind: 'sourceUnchanged'; sourceId: SourceId };

export type PromiseStatus = {
  kind: 'broken' | 'checkAgain' | 'waitingForApproval' | 'safe';
  reasons: readonly Reason[];
};

export function promiseStatus(promise: BidPromise, sources: Sources, now: Date): PromiseStatus {
  const results = promise.checks.map((check) => ({ check, result: runCheck(check, sources, now) }));

  const broken = results
    .filter(({ result }) => result.kind === 'failed')
    .map(({ check }): Reason => ({ kind: 'checkFailed', check }));
  if (broken.length > 0) {
    return { kind: 'broken', reasons: broken };
  }

  const unclear = [
    ...results.flatMap(({ result }): Reason[] =>
      result.kind === 'missing' ? [{ kind: 'sourceMissing', sourceId: result.sourceId }] : [],
    ),
    ...promise.uses.flatMap((sourceId) => findUnclear(sourceId, promise.approval, sources)),
  ];
  if (unclear.length > 0) {
    return { kind: 'checkAgain', reasons: unclear };
  }

  if (promise.approval?.promiseVersion !== promise.version) {
    return { kind: 'waitingForApproval', reasons: [{ kind: 'notApproved' }] };
  }

  return {
    kind: 'safe',
    reasons: promise.uses.map((sourceId) => ({ kind: 'sourceUnchanged', sourceId })),
  };
}

function findUnclear(sourceId: SourceId, approval: Approval | null, sources: Sources): Reason[] {
  const source = sources.get(sourceId);
  if (!source) {
    return [{ kind: 'sourceMissing', sourceId }];
  }
  if (approval && approval.sourceVersions.get(sourceId) !== source.version) {
    return [{ kind: 'sourceChanged', sourceId }];
  }
  return [];
}
