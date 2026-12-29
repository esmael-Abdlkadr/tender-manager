import { describe, expect, it } from 'vitest';
import { readNotice } from './notice-reader.js';

const lot = {
  id: '1',
  description: null,
  contractPeriod: { startDate: '2027-03-01T00:00:00Z', endDate: '2029-02-28T23:59:59Z' },
  value: { amountGross: 120_000, currency: 'GBP' },
  awardCriteria: {
    criteria: [
      { type: 'quality', name: 'Method', numbers: [{ number: 40 }], description: 'Your plan.' },
      { type: 'quality', name: 'Social value', numbers: [{ number: 10 }] },
      { type: 'price', name: 'Price', numbers: [{ number: 50 }] },
    ],
  },
  selectionCriteria: { criteria: [{ description: 'ISO 9001' }] },
};

const tender = {
  description: 'School meals',
  tenderPeriod: { endDate: '2027-01-20T12:00:00Z' },
  riskDetails: null,
  lots: [lot],
};

function read(data: unknown) {
  return readNotice({ id: '200001-2026', publishedAt: new Date(), tender: data });
}

describe('readNotice', () => {
  it('reads a notice with missing parts and puts marks of one type together', () => {
    expect(read(tender).sections).toEqual([
      { id: 'description', title: 'What the buyer needs', text: 'School meals' },
      { id: 'last-day', title: 'Last day to send', text: '2027-01-20T12:00:00Z' },
      {
        id: 'contract-period',
        title: 'Contract period',
        text: '2027-03-01T00:00:00Z to 2029-02-28T23:59:59Z',
      },
      { id: 'contract-value', title: 'Contract value', text: '120000 GBP with VAT' },
      {
        id: 'award-quality',
        title: 'How the buyer gives marks: quality',
        text: 'Method 40%\nYour plan.\n\nSocial value 10%',
      },
      { id: 'award-price', title: 'How the buyer gives marks: Price', text: 'Price 50%' },
      { id: 'selection-other', title: 'Who can take part: other', text: 'ISO 9001' },
    ]);
  });

  it('keeps the parts of different lots apart', () => {
    const { sections } = read({ ...tender, lots: [lot, { ...lot, id: '2' }] });
    const ids = sections.map(({ id }) => id);

    expect(ids).toContain('lot-1-award-price');
    expect(ids).toContain('lot-2-award-price');
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('uses the last day to ask to take part when there is no last day to send', () => {
    const expressionOfInterestDeadline = '2027-01-11T17:00:00Z';
    const notice = read({ ...tender, tenderPeriod: undefined, expressionOfInterestDeadline });

    expect(notice.closesAt).toEqual(new Date(expressionOfInterestDeadline));
  });

  it('refuses a notice without a last day', () => {
    expect(() => read({ ...tender, tenderPeriod: undefined })).toThrow('has no last day');
  });
});
