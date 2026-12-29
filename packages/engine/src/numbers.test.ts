import { describe, expect, it } from 'vitest';
import { numbersIn } from './numbers.js';

describe('numbersIn', () => {
  it.each([
    ['Cyber and Data Protection Insurance = £1m', [1_000_000]],
    ['a yearly turnover of 1,200,000 GBP', [1_200_000]],
    ['a turnover of 2.5 million', [2_500_000]],
    ['Current ratio of 1.0 or greater.', [1]],
    ['now 60% quality and 40% price', [60, 40]],
    ['60/40', [60, 40]],
    ['a minimum annual turnover of 5 x the price', [5]],
    ['open for 3 months', [3]],
    ['see Document 4a', []],
    ['Positive overall net assets.', []],
  ])('reads "%s"', (text, expected) => {
    expect(numbersIn(text)).toEqual(expected);
  });
});
