import { compareSections } from '@tender/engine';
import { readValue, writeValue } from '../ai/value-text.js';
import type { NoticeRow, RuleVersionRow, SavedRule } from '../tenders/tenders.queries.js';
import type { ChangeInput, ChangeReading, KnownRule } from './read-change.js';
import { toRuleId } from './rule-id.js';

type Sections = Pick<NoticeRow, 'sections'>;

export function currentRules(ruleVersions: readonly SavedRule[]): SavedRule[] {
  const versionsByRule = Map.groupBy(ruleVersions, ({ ruleId }) => ruleId);
  return [...versionsByRule.values()].flatMap((versions) => versions.at(-1) ?? []);
}

export function toKnownRules(rules: readonly SavedRule[]): KnownRule[] {
  return rules.map(({ ruleId, title, value }) => ({
    id: ruleId,
    title,
    kind: value.kind,
    value: writeValue(value),
  }));
}

export function toChangeInput(
  rules: readonly SavedRule[],
  before: Sections,
  after: Sections,
): ChangeInput {
  return {
    knownRules: toKnownRules(rules),
    changedSections: compareSections(before.sections, after.sections),
  };
}

export function toRuleVersions(
  { rules }: ChangeReading,
  known: readonly SavedRule[],
  notice: Pick<NoticeRow, 'id' | 'tenderId'>,
): RuleVersionRow[] {
  return rules.map(({ ruleId, title, value, quotes, otherWay }) => {
    const old = known.find((rule) => rule.ruleId === ruleId);
    const newValue = readValue(old?.value.kind ?? 'text', value);
    if (!newValue) {
      throw new Error(`The value of the rule "${title}" was not checked`);
    }
    return {
      tenderId: notice.tenderId,
      noticeId: notice.id,
      ruleId: old?.ruleId ?? toRuleId(title),
      version: (old?.version ?? 0) + 1,
      title: old?.title ?? title,
      value: newValue,
      quotes,
      otherWay,
    };
  });
}
