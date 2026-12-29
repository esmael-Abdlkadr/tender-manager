import type { Fact, Goal } from '@tender/contract';
import { instant, money, number, text, type Value } from '@tender/engine';

export const demoGoal: Goal = {
  about:
    'We are a team of 6. We build and run web systems for schools, councils and public offices: finance, records, maps and websites. We do not sell licences or hardware of other companies.',
  words: '',
  maximumPounds: 500_000,
};

export const demoFacts: readonly Fact[] = [
  fact('past-project', 'Past project', text('Finance system for a school group')),
  fact('team-size', 'Team size', number(6)),
  fact('team-free-from', 'Team is free from', instant('2027-03-01T00:00:00Z')),
  fact('price', 'Our price', money(230_000)),
  { ...fact('lowest-price', 'Our lowest price', money(210_000)), isPrivate: true },
  fact('yearly-sales', 'Our yearly sales', money(1_200_000)),
  fact('function-list', 'Product function list', text('Version 3')),
  fact('credit-score', 'Credit score', number(62)),
  fact('current-ratio', 'Current ratio', number(1.6)),
  fact('gearing-ratio', 'Gearing ratio', number(0.8)),
  fact('profit', 'Profit last year', money(84_000)),
  fact('net-assets', 'Net assets', money(310_000)),
  fact('cyber-insurance', 'Our cyber insurance', money(1_000_000)),
  {
    ...fact('weeks-between-starts', 'Weeks between two project starts', number(8)),
    isPrivate: true,
  },
];

function fact(id: string, title: string, value: Value): Fact {
  return { id, title, version: 1, value, isPrivate: false };
}
