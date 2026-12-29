import { demoFacts } from '@tender/demo';
import { describe, expect, it } from 'vitest';
import { checkAnswer } from '../ai/ai-task.js';
import { readRules, type StrictRule, toRulesInput } from './read-rules.js';

const input = toRulesInput(demoFacts, [
  {
    id: 'part-1',
    title: 'Part 1',
    text: 'A minimum annual turnover of 5 x the contract price.\nInsurance: £2 million, or a commitment to obtain it.',
  },
]);

const sales: StrictRule = {
  title: 'Yearly sales',
  quote: 'A minimum annual turnover of 5 x the contract price.',
  limit: { factId: 'yearly-sales', operator: 'atLeast', amount: 5, isTimesPrice: true },
  otherWay: null,
};

const insurance: StrictRule = {
  title: 'Insurance',
  quote: 'Insurance: £2 million',
  limit: { factId: 'cyber-insurance', operator: 'atLeast', amount: 2_000_000, isTimesPrice: false },
  otherWay: 'or a commitment to obtain it',
};

function problemsOf(...rules: unknown[]): string[] {
  const checked = checkAnswer(readRules, input, { rules });
  return checked.kind === 'wrong' ? checked.problems : [];
}

describe('reading strict rules', () => {
  it('accepts rules that are written in the notice', () => {
    expect(problemsOf(sales, insurance)).toEqual([]);
  });

  it('never sends a private fact to the model', () => {
    const ids = input.companyFacts.map(({ id }) => id);

    expect(ids).toContain('yearly-sales');
    expect(ids).not.toContain('lowest-price');
  });

  it.each([
    [{ ...sales, quote: 'A minimum turnover of 5 x the price.' }, 'is not in the sections'],
    [{ ...insurance, otherWay: 'or a promise to buy it' }, 'is not in the sections'],
    [{ ...sales, quote: ' ' }, 'is not in the sections'],
    [
      { ...insurance, limit: { ...insurance.limit, amount: 200_000 } },
      'The amount is not a number in',
    ],
    [
      { ...sales, limit: { ...sales.limit, factId: 'credit-score' } },
      'cannot be a number of times the price',
    ],
    [{ ...sales, limit: { ...sales.limit, factId: 'lowest-price' } }, 'factId'],
  ])('refuses a wrong rule %#', (rule, problem) => {
    expect(problemsOf(rule).join()).toContain(problem);
  });

  it('refuses the same title two times', () => {
    expect(problemsOf(sales, sales).join()).toContain('two times');
  });
});
