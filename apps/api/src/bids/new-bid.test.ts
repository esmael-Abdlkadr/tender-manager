import { demoFacts } from '@tender/demo';
import { instant, money, text } from '@tender/engine';
import { describe, expect, it } from 'vitest';
import type { NoticeRow } from '../tenders/tenders.queries.js';
import { readNotice, readReleases } from '../tenders/notice-reader.js';
import { gisTenderId, readGisRelease } from '../testing/gis-tender.js';
import { countParts, type KnownTender, planBid } from './new-bid.js';

const found: KnownTender = {
  title: 'Corporate Geographic Information System (GIS)',
  hasVat: true,
  rules: [],
  startsAt: new Date('2027-04-20T23:00:00Z'),
  value: money(263_997),
};

async function readGisNotice(): Promise<NoticeRow> {
  const release = await readGisRelease('2027-01-28T12:00:00Z');
  const [latest] = readReleases({ records: [{ releases: [release] }] });
  if (!latest) {
    throw new Error('The record has no notice');
  }
  return { ...readNotice(latest), tenderId: gisTenderId };
}

describe('planBid', () => {
  it('reads the rules of a real notice and sets the highest price without VAT', async () => {
    const { price, rules } = planBid(found, await readGisNotice(), demoFacts);

    expect(price.value).toEqual(money(219_997));
    expect(rules.map(({ title, value }) => [title, value])).toEqual([
      ['What the buyer needs', text('Corporate Geographic Information System (GIS)')],
      ['Contract start', instant('2027-04-20T23:00:00.000Z')],
      ['Last day to send', instant('2027-01-28T12:00:00.000Z')],
      ['Contract value with VAT', money(263_997)],
      ['Quality', text('60% of the marks')],
      ['Price', text('40% of the marks')],
    ]);
  });

  it('copies every quote from the notice', async () => {
    const notice = await readGisNotice();
    const { rules } = planBid(found, notice, demoFacts);
    const quotes = rules.flatMap((rule) => rule.quotes);

    expect(quotes.length).toBeGreaterThan(0);
    for (const quote of quotes) {
      const section = notice.sections.find(({ id }) => id === quote.sectionId);
      expect(section?.text).toContain(quote.text);
    }
  });

  it('writes only the sentences that code can check', async () => {
    const { promises } = planBid(found, await readGisNotice(), demoFacts);

    expect(promises.map(({ key, ready }) => [key, ready?.sentence ?? null])).toEqual([
      ['needs', null],
      ['price', 'Our total price is {price} without VAT.'],
      ['start', 'We can start on {contract-start}.'],
      ['rule-quality', null],
      ['deadline', 'We send our offer before {last-day}.'],
    ]);
  });

  it('keeps the price under a rule about yearly sales', async () => {
    const rules: KnownTender['rules'] = [
      {
        title: 'Yearly sales',
        quote: 'Turnover must be at least ten times the price.',
        limit: { factId: 'yearly-sales', operator: 'atLeast', amount: 10, isTimesPrice: true },
        otherWay: null,
      },
    ];
    const plan = planBid({ ...found, rules }, await readGisNotice(), demoFacts);
    expect(plan.price.value).toEqual(money(120_000));
  });
});

describe('countParts', () => {
  it.each([
    [['description', 'lot-description'], 1],
    [['lot-1-title', 'lot-1-value', 'lot-2-title'], 2],
  ])('counts the parts of %j', (ids, count) => {
    expect(countParts(ids.map((id) => ({ id, title: id, text: '' })))).toBe(count);
  });
});
