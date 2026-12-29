import type { Section } from '@tender/engine';
import type { KnownRule } from '../guard/read-change.js';

const dates = /(^|-)(last-day|join-day|question-day)$/;
const shortTexts = /(^|-)(contract-value|contract-period)$/;
const marks = /(^|-)award-/;

export function readBasicRules(sections: readonly Section[]): KnownRule[] {
  return sections.flatMap(({ id, text, title }): KnownRule[] => {
    if (dates.test(id)) {
      return [{ id, title, kind: 'instant', value: text }];
    }
    if (shortTexts.test(id)) {
      return [{ id, title, kind: 'text', value: text }];
    }
    const percentages = marks.test(id) ? (text.match(/\d+(\.\d+)?%/g) ?? []) : [];
    return percentages.length > 0
      ? [{ id, title, kind: 'text', value: percentages.join(' / ') }]
      : [];
  });
}
