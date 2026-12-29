import { money } from '@tender/engine';
import { describe, expect, it } from 'vitest';
import type { FoundTenderRow } from '../scout/found-tender.js';
import { searchTenders } from './search-tenders.js';

const everything = { words: [], maximumPounds: null, startsAfter: null };

const tenders = [
  tender('Road works', 'A new website for the project', 90_000, '2027-03-01'),
  tender('Website for a council', 'A website', 120_000, '2027-07-01'),
  tender('Payroll', 'Software for salaries', null, null),
];

describe('the search in the open tenders', () => {
  it('puts a tender with the word in its title first', () => {
    expect(search({ words: ['Website '] })).toEqual(['tender-2', 'tender-1']);
  });

  it('shows all of them without words', () => {
    expect(search({})).toEqual(['tender-1', 'tender-2', 'tender-3']);
  });

  it('leaves out tenders without a price or a first day when these matter', () => {
    expect(search({ maximumPounds: 100_000 })).toEqual(['tender-1']);
    expect(search({ startsAfter: '2027-05-31' })).toEqual(['tender-2']);
  });
});

function search(change: Partial<typeof everything> | { words: string[] } | object): string[] {
  return searchTenders({ tenders }, { ...everything, ...change }).map(({ name }) => name);
}

function tender(
  title: string,
  description: string,
  pounds: number | null,
  startsAt: string | null,
): FoundTenderRow {
  return {
    title,
    description,
    value: pounds === null ? null : money(pounds),
    startsAt: startsAt === null ? null : new Date(startsAt),
  } as FoundTenderRow;
}
