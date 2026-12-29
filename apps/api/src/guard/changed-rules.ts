import { compareSections } from '@tender/engine';
import { readValue, writeValue } from '../ai/value-text.js';
import type { NoticeRow, RuleVersionRow } from '../tenders/tenders.queries.js';
import type { ChangeInput, ChangeReading } from './read-change.js';

type Sections = Pick<NoticeRow, 'sections'>;

export function currentRules(ruleVersions: readonly RuleVersionRow[]): RuleVersionRow[] {
  const versionsByRule = Map.groupBy(ruleVersions, ({ ruleId }) => ruleId);
  return [...versionsByRule.values()].flatMap((versions) => versions.at(-1) ?? []);
}

export function toChangeInput(
  rules: readonly RuleVersionRow[],
  before: Sections,
  after: Sections,
): ChangeInput {
  return {
    knownRules: rules.map(({ ruleId, title, value }) => ({
      id: ruleId,
      title,
      kind: value.kind,
      value: writeValue(value),
    })),
    changedSections: compareSections(before.sections, after.sections),
  };
}

export function toRuleVersions(
  { rules }: ChangeReading,
  known: readonly RuleVersionRow[],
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

function toRuleId(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}
