import { demoRules, demoTender } from '@tender/demo';
import { compareSections, text, withoutExtraSpaces } from '@tender/engine';
import { beforeAll, describe, expect, it } from 'vitest';
import { Database } from '../db/database.js';
import { startTestApp } from '../testing/test-app.js';
import { readDemoNotices } from './demo-tender.js';
import { type NoticeRow, readTenderAt, type RuleVersionRow } from './tenders.queries.js';

describe('the demo tender', () => {
  let first: NoticeRow;
  let change: NoticeRow;
  let rules: RuleVersionRow[];

  beforeAll(async () => {
    ({ first, change } = await readDemoNotices());

    const { app } = await startTestApp();
    const { ruleVersions } = await app.get(Database).asSystem((tx) => readTenderAt(tx, change.id));
    rules = ruleVersions;
    await app.close();
  });

  it('is the real tender with the real change of 15 December', () => {
    expect(first.id).toBe(demoTender.firstNoticeId);
    expect(change.id).toBe(demoTender.changeNoticeId);
    expect(change.publishedAt.toISOString()).toBe('2026-12-15T15:59:05.000Z');
  });

  it('quotes the real notice for every rule', () => {
    const quotes = rules.flatMap(({ noticeId, otherWay, quotes }) =>
      [...quotes, ...(otherWay ? [otherWay] : [])].map((passage) => ({ ...passage, noticeId })),
    );
    const wrongQuotes = quotes.filter(({ noticeId, sectionId, text }) => {
      const { sections } = noticeId === first.id ? first : change;
      const section = sections.find(({ id }) => id === sectionId);
      return !withoutExtraSpaces(section?.text ?? '').includes(withoutExtraSpaces(text));
    });

    expect(quotes.length).toBeGreaterThan(demoRules.length);
    expect(wrongQuotes).toEqual([]);
  });

  it('has the three changed rules that the model read', () => {
    const changed = rules.filter(({ noticeId }) => noticeId === change.id);

    expect(Object.fromEntries(changed.map(({ ruleId, value }) => [ruleId, value]))).toEqual({
      'finance-check': text('Five limits'),
      'quality-and-price': text('60/40'),
      'software-functions': text('45%'),
    });
  });

  it('has the five finance limits as numbers that code can compare', () => {
    const financeCheck = rules.find(
      ({ noticeId, ruleId }) => ruleId === 'finance-check' && noticeId === change.id,
    );
    const limits = financeCheck?.quotes.map(({ limit }) => [limit?.operator, limit?.amount]);

    expect(limits).toEqual([
      ['above', 50],
      ['atLeast', 1],
      ['atMost', 2],
      ['above', 0],
      ['above', 0],
    ]);
    expect(financeCheck?.otherWay).not.toBeNull();
  });

  it('changed in three sections, and only the spaces changed in the finance section', () => {
    const textOf = ({ sections }: NoticeRow, id: string) =>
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
