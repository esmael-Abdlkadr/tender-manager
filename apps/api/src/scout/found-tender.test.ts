import { describe, expect, it } from 'vitest';
import { readFirstTenders } from './first-tenders.js';
import { readScoutNews } from './found-tender.js';

const release = {
  ocid: 'ocds-1',
  id: '1-2026',
  date: '2026-12-28T10:00:00Z',
  tag: ['tender'],
  buyer: { name: 'Leeds City Council' },
  tender: {
    title: 'Payroll software',
    value: { amount: 90_000, amountGross: 108_000, currency: 'GBP' },
    tenderPeriod: { endDate: '2027-01-30T12:00:00Z' },
    items: [{ additionalClassifications: [{ id: '48450000' }] }],
  },
};

function read(tender: Record<string, unknown>) {
  const news = readScoutNews({ ...release, tender: { ...release.tender, ...tender } });
  return news?.kind === 'found' ? news.tender : null;
}

describe('reading new notices', () => {
  it('reads every saved real notice', async () => {
    const news = await readFirstTenders();

    expect(news.map(({ kind }) => kind)).toEqual([
      ...Array.from({ length: 6 }, () => 'found'),
      'cancelled',
      'found',
      'found',
    ]);
  });

  it('uses one part for the same words in six lots', async () => {
    const news = await readFirstTenders();
    const academy = news.find(
      (item) => item.kind === 'found' && item.tender.buyer === 'THE ROYAL ACADEMY OF ENGINEERING',
    );

    const sections = academy?.kind === 'found' ? academy.tender.sections : [];
    expect(new Set(sections.map(({ text }) => text)).size).toBe(sections.length);
    expect(sections.some(({ text }) => text.includes('annual turnover of £3 million'))).toBe(true);
  });

  it('keeps a tender only when most of its codes are software', () => {
    const codes = (...ids: string[]) => ({
      items: [{ additionalClassifications: ids.map((id) => ({ id })) }],
    });

    expect(read(codes('38221000', '48000000', '72000000'))).not.toBeNull();
    expect(read(codes('31000000', '42000000', '48000000'))).toBeNull();
    expect(read(codes())).toBeNull();
  });

  it('uses the first closing date', () => {
    expect(read({ expressionOfInterestDeadline: '2027-01-11T17:00:00Z' })?.closesAt).toEqual(
      new Date('2027-01-11T17:00:00Z'),
    );
    expect(read({ tenderPeriod: {} })).toBeNull();
  });

  it('says when the value is only known with VAT', () => {
    expect(read({})).toMatchObject({ value: { pence: 9_000_000 }, hasVat: false });
    expect(read({ value: { amountGross: 108_000, currency: 'GBP' } })).toMatchObject({
      value: { pence: 10_800_000 },
      hasVat: true,
    });
    expect(read({ value: { amount: 90_000, currency: 'EUR' } })?.value).toBeNull();
  });

  it.each([null, {}, { ocid: 'ocds-1', tag: [] }, { ...release, tag: ['award'] }])(
    'ignores %j',
    (data) => {
      expect(readScoutNews(data)).toBeNull();
    },
  );
});
