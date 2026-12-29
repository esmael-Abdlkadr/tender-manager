import type { Bid, Rule } from '@tender/contract';
import { demoTender } from '@tender/demo';
import type { Source, Sources, Wording } from '@tender/engine';
import type { TitledSources } from '@tender/text';
import type { TenderAtNotice } from '../tenders/tenders.queries.js';
import type { SavedBid, SavedPromise } from './bids.queries.js';

export function readSources({
  facts,
  ruleVersions,
}: Pick<SavedBid, 'facts' | 'ruleVersions'>): Sources {
  const rules = ruleVersions.map(({ ruleId, version, value, quotes }) => ({
    id: ruleId,
    version,
    value,
    quotes,
  }));
  return new Map([...rules, ...facts].map((source): [string, Source] => [source.id, source]));
}

export function toTitledSources({ facts, rules }: Pick<Bid, 'facts' | 'rules'>): TitledSources {
  return new Map([...rules, ...facts].map((source) => [source.id, source]));
}

export function readTitledSources(saved: SavedBid): TitledSources {
  return toTitledSources({ rules: readRules(saved), facts: saved.facts });
}

export function isExample({ tender }: Pick<SavedBid, 'tender'>): boolean {
  return tender.id === demoTender.id;
}

export function isStillOpen(saved: SavedBid, now: Date): boolean {
  return !saved.stoppedAt && (isExample(saved) || saved.notice.closesAt > now);
}

export function isFirstDraftOpen({ promises }: SavedBid): boolean {
  return promises.some(({ approval }) => approval === null);
}

export function currentWording({ approval, draft, key, outline }: SavedPromise): Wording {
  const wording = approval ?? draft ?? (outline && { ...outline, sentence: '' });
  if (!wording) {
    throw new Error(`The promise ${key} has no sentence`);
  }
  return wording;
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
