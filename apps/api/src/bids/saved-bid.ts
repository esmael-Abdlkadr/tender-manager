import type { Bid, BidPromise, Rule } from '@tender/contract';
import {
  bidReadiness,
  compareSections,
  promiseStatus,
  type SectionChange,
  type Source,
  type Sources,
  type Wording,
} from '@tender/engine';
import type { TenderAtNotice } from '../tenders/tenders.queries.js';
import type { PromiseApproval, PromiseDraft, SavedBid, SavedPromise } from './bids.queries.js';

export function toBid(saved: SavedBid): Bid {
  const { id, tender, notice, facts } = saved;
  const sources = readSources(saved);
  const rules = readRules(saved);
  const promises = saved.promises.map((promise) =>
    checkPromise(promise, sources, notice.publishedAt),
  );

  return {
    id,
    title: tender.title,
    buyer: tender.buyer,
    notice: {
      id: notice.id,
      url: notice.url,
      publishedAt: notice.publishedAt.toISOString(),
      closesAt: notice.closesAt.toISOString(),
    },
    readiness: bidReadiness(
      promises,
      rules.map((rule) => rule.id),
    ),
    unexplainedChanges: findUnexplainedChanges(saved),
    rules,
    facts,
    promises,
  };
}

export function readSources({
  facts,
  ruleVersions,
}: Pick<SavedBid, 'facts' | 'ruleVersions'>): Sources {
  const rules = ruleVersions.map(({ ruleId, version, value }) => ({ id: ruleId, version, value }));
  return new Map([...rules, ...facts].map((source): [string, Source] => [source.id, source]));
}

export function currentWording({
  approval,
  draft,
  key,
}: SavedPromise): PromiseApproval | PromiseDraft {
  const wording = approval ?? draft;
  if (!wording) {
    throw new Error(`The promise ${key} has no sentence`);
  }
  return wording;
}

function checkPromise(promise: SavedPromise, sources: Sources, now: Date): BidPromise {
  const { key, title, approval, draft, job } = promise;
  const wording = onlyWording(currentWording(promise));

  return {
    id: key,
    title,
    status: promiseStatus({ wording, isApproved: approval !== null }, sources, now),
    approvalVersion: approval?.version ?? 0,
    wording,
    job: job && { id: job.id, state: job.state, failure: job.failure },
    draft: draft && {
      ...onlyWording(draft),
      meaning: draft.meaning,
      unproven: draft.unproven,
      model: draft.model,
      answeredAt: draft.answeredAt.toISOString(),
      isSavedAnswer: draft.isSavedAnswer,
    },
  };
}

function onlyWording({ sentence, checks, sourceVersions }: Wording): Wording {
  return { sentence, checks, sourceVersions };
}

export function readRules({ notice, ruleVersions }: TenderAtNotice): Rule[] {
  const versionsByRule = Map.groupBy(ruleVersions, ({ ruleId }) => ruleId);

  return [...versionsByRule.entries()].flatMap(([id, versions]) => {
    const [current, previous] = versions.toReversed();
    if (!current) {
      return [];
    }
    const { title, version, value, quotes, otherWay, noticeId } = current;
    const before = noticeId === notice.id ? (previous?.value ?? null) : null;
    return [{ id, title, version, value, quotes, otherWay, before }];
  });
}

function findUnexplainedChanges({
  notice,
  previousNotice,
  ruleVersions,
}: TenderAtNotice): SectionChange[] {
  if (!previousNotice) {
    return [];
  }
  const explained = new Set(
    ruleVersions
      .filter(({ noticeId }) => noticeId === notice.id)
      .flatMap(({ quotes }) => quotes.map(({ sectionId }) => sectionId)),
  );
  return compareSections(previousNotice.sections, notice.sections).filter(
    ({ id }) => !explained.has(id),
  );
}
