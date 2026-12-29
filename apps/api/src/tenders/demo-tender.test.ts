import { demoRules, demoTender } from '@tender/demo';
import { compareSections, withoutExtraSpaces } from '@tender/engine';
import { beforeAll, describe, expect, it } from 'vitest';
import { readDemoNotices } from './demo-tender.js';
import type { Notice } from './notice-reader.js';

describe('the demo tender', () => {
  let first: Notice;
  let change: Notice;

  beforeAll(async () => {
    [first, change] = (await readDemoNotices()) as [Notice, Notice];
  });

  it('is the real tender with the real change of 15 December', () => {
    expect(first.id).toBe(demoTender.firstNoticeId);
    expect(change.id).toBe(demoTender.changeNoticeId);
    expect(change.publishedAt.toISOString()).toBe('2026-12-15T15:59:05.000Z');
  });

  it.each(demoRules)('$id version $version quotes the real notice', ({ noticeId, quotes }) => {
    const { sections } = noticeId === first.id ? first : change;
    const textOf = (id: string) => sections.find((section) => section.id === id)?.text ?? '';

    expect(quotes).not.toHaveLength(0);
    for (const { sectionId, text } of quotes) {
      expect(withoutExtraSpaces(textOf(sectionId))).toContain(text);
    }
  });

  it('changed in three sections, and only the spaces changed in the finance section', () => {
    const textOf = ({ sections }: Notice, id: string) =>
      sections.find((section) => section.id === id)?.text;

    expect(textOf(first, 'selection-economic')).not.toBe(textOf(change, 'selection-economic'));
    expect(compareSections(first.sections, change.sections).map(({ id }) => id)).toEqual([
      'award-quality',
      'award-price',
      'message',
    ]);
  });

  it('gives the new finance limits only in the message', () => {
    const sectionsWithLimit = change.sections.filter(({ text }) => text.includes('Creditsafe'));

    expect(sectionsWithLimit.map(({ id }) => id)).toEqual(['message']);
  });
});
