import { withoutExtraSpaces } from '@tender/engine';
import type { Finding, MarkedChange, MarkedItem } from './marked-change.js';

export type Score = {
  found: readonly MarkedItem[];
  missed: readonly MarkedItem[];
  falseAlarms: readonly Finding[];
  withoutProof: readonly Finding[];
};

export function scoreFindings(change: MarkedChange, findings: readonly Finding[]): Score {
  const important = change.items.filter(({ isImportant }) => isImportant === 'yes');
  const isFound = (item: MarkedItem) => findings.some((finding) => isAbout(finding, item));
  const texts = [...change.before, ...change.after].map(({ text }) => toPlain(text));

  return {
    found: important.filter(isFound),
    missed: important.filter((item) => !isFound(item)),
    falseAlarms: findings.filter(
      (finding) =>
        !change.items.some((item) => item.isImportant !== 'no' && isAbout(finding, item)),
    ),
    withoutProof: findings.filter(({ quotes }) =>
      quotes.some((quote) => !texts.some((text) => text.includes(toPlain(quote)))),
    ),
  };
}

function isAbout({ quotes }: Finding, { after, before }: MarkedItem): boolean {
  const itemTexts = [after, before].map(toPlain).filter(Boolean);
  return quotes
    .map(toPlain)
    .filter(Boolean)
    .some((quote) => itemTexts.some((text) => text.includes(quote) || quote.includes(text)));
}

function toPlain(text: string): string {
  return withoutExtraSpaces(text).toLowerCase();
}
