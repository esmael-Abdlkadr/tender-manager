import { expect, it } from 'vitest';
import { readBasicRules } from './basic-rules.js';

it('knows the dates, the value and the marks of a tender before a change', () => {
  const sections = [
    { id: 'description', title: 'What the buyer needs', text: 'School meals, 100% fresh' },
    { id: 'last-day', title: 'Last day to send', text: '2027-01-20T12:00:00Z' },
    { id: 'lot-2-contract-value', title: 'Lot 2: Contract value', text: '120000 GBP' },
    { id: 'award-quality', title: 'Marks: quality', text: 'Method 40%\nYour plan.\n\nTeam 10%' },
    { id: 'award-method', title: 'Marks', text: 'The best mix of price and quality.' },
  ];

  expect(readBasicRules(sections)).toEqual([
    { id: 'last-day', title: 'Last day to send', kind: 'instant', value: '2027-01-20T12:00:00Z' },
    {
      id: 'lot-2-contract-value',
      title: 'Lot 2: Contract value',
      kind: 'text',
      value: '120000 GBP',
    },
    { id: 'award-quality', title: 'Marks: quality', kind: 'text', value: '40% / 10%' },
  ]);
});
