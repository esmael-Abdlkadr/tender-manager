import type { FoundRule } from '@tender/contract';
import type { PdfPage } from '@tender/pdf';
import { formatValue } from '@tender/text';
import { currentRules, toKnownRules, toRuleVersions } from '../guard/changed-rules.js';
import type { ChangeInput, ChangeReading } from '../guard/read-change.js';
import type { NoticeRow, SavedRule } from '../tenders/tenders.queries.js';

export function toFileInput(
  ruleVersions: readonly SavedRule[],
  pages: readonly PdfPage[],
): ChangeInput {
  return {
    knownRules: toKnownRules(currentRules(ruleVersions)).toSorted((a, b) =>
      a.id.localeCompare(b.id),
    ),
    changedSections: pages.map(({ number, text }) => ({
      id: `page-${number}`,
      title: `Page ${number}`,
      before: null,
      after: text,
    })),
  };
}

export function toFoundRules(
  reading: ChangeReading,
  ruleVersions: readonly SavedRule[],
  notice: Pick<NoticeRow, 'id' | 'tenderId'>,
): FoundRule[] {
  const known = currentRules(ruleVersions);
  return toRuleVersions(reading, known, notice)
    .map(({ otherWay, quotes, ruleId, title, value }) => ({
      id: ruleId,
      title,
      value,
      quotes,
      otherWay,
      before: known.find((rule) => rule.ruleId === ruleId)?.value ?? null,
    }))
    .filter(isDifferent);
}

export function toFileRules(
  rules: readonly FoundRule[],
  ruleVersions: readonly SavedRule[],
  noticeId: string,
): SavedRule[] {
  const known = currentRules(ruleVersions);
  return rules.map(({ id, otherWay, quotes, title, value }) => ({
    noticeId,
    ruleId: id,
    version: (known.find((rule) => rule.ruleId === id)?.version ?? 0) + 1,
    title,
    value,
    quotes,
    otherWay,
  }));
}

function isDifferent({ before, quotes, value }: FoundRule): boolean {
  if (before === null || formatValue(before) !== formatValue(value)) {
    return true;
  }
  return value.kind === 'text' && quotes.some(({ limit }) => limit !== null);
}
