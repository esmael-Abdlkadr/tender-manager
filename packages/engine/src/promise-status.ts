import { type Check, runCheck } from './check.js';
import { hasUncheckedLimit } from './limits.js';
import { sourcesOfSentence, typedNumbers } from './sentence.js';
import type { SourceId, Sources } from './sources.js';
import { sourcesOf, type Wording } from './wording.js';

export type WrittenPromise = {
  wording: Wording;
  isApproved: boolean;
};

export type Reason =
  | { kind: 'checkFailed'; check: Check }
  | { kind: 'cannotCompare'; check: Check }
  | { kind: 'sourceMissing'; sourceId: SourceId }
  | { kind: 'sourceChanged'; sourceId: SourceId }
  | { kind: 'limitNotChecked'; sourceId: SourceId }
  | { kind: 'numberWithoutSource'; number: string }
  | { kind: 'privateSource'; sourceId: SourceId }
  | { kind: 'notApproved' }
  | { kind: 'sourceUnchanged'; sourceId: SourceId };

export type PromiseStatus = {
  kind: 'broken' | 'checkAgain' | 'waitingForApproval' | 'safe';
  reasons: readonly Reason[];
};

export function promiseStatus(
  { wording, isApproved }: WrittenPromise,
  sources: Sources,
  now: Date,
): PromiseStatus {
  const results = wording.checks.map((check) => ({ check, result: runCheck(check, sources, now) }));
  const checksWith = (result: 'failed' | 'cannotCompare') =>
    results.filter((item) => item.result === result).map(({ check }) => check);

  const broken = checksWith('failed').map((check): Reason => ({ kind: 'checkFailed', check }));
  if (broken.length > 0) {
    return { kind: 'broken', reasons: broken };
  }

  const unclear = [
    ...checksWith('cannotCompare').map((check): Reason => ({ kind: 'cannotCompare', check })),
    ...sourcesOf(wording).flatMap((sourceId) => findProblem(sourceId, wording, sources)),
    ...typedNumbers(wording.sentence).map((number): Reason => ({
      kind: 'numberWithoutSource',
      number,
    })),
    ...sourcesOfSentence(wording.sentence)
      .filter((sourceId) => sources.get(sourceId)?.isPrivate)
      .map((sourceId): Reason => ({ kind: 'privateSource', sourceId })),
  ];
  if (unclear.length > 0) {
    return { kind: 'checkAgain', reasons: unclear };
  }

  if (!isApproved) {
    return { kind: 'waitingForApproval', reasons: [{ kind: 'notApproved' }] };
  }

  return {
    kind: 'safe',
    reasons: sourcesOf(wording).map((sourceId) => ({ kind: 'sourceUnchanged', sourceId })),
  };
}

export function canStart({ kind, reasons }: PromiseStatus): boolean {
  return kind === 'safe' || reasons.every((reason) => reason.kind === 'limitNotChecked');
}

function findProblem(sourceId: SourceId, wording: Wording, sources: Sources): Reason[] {
  const source = sources.get(sourceId);
  if (!source) {
    return [{ kind: 'sourceMissing', sourceId }];
  }
  if (source.version !== wording.sourceVersions[sourceId]) {
    return [{ kind: 'sourceChanged', sourceId }];
  }
  return hasUncheckedLimit(source, wording.checks) ? [{ kind: 'limitNotChecked', sourceId }] : [];
}
