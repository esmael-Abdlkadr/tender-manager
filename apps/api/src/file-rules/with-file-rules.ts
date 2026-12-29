import type { SavedRule } from '../tenders/tenders.queries.js';

export function withFileRules(
  published: readonly SavedRule[],
  fromFiles: readonly SavedRule[],
): SavedRule[] {
  const moved = published.map((rule) => ({ ...rule, version: freeVersion(rule, fromFiles) }));
  const versionsByRule = Map.groupBy([...moved, ...fromFiles], ({ ruleId }) => ruleId);
  return [...versionsByRule.values()].flatMap((versions) => versions.toSorted(byVersion));
}

function freeVersion({ ruleId, version }: SavedRule, fromFiles: readonly SavedRule[]): number {
  return fromFiles
    .filter((rule) => rule.ruleId === ruleId)
    .toSorted(byVersion)
    .reduce((free, { version: taken }) => (taken <= free ? free + 1 : free), version);
}

function byVersion(first: SavedRule, second: SavedRule): number {
  return first.version - second.version;
}
