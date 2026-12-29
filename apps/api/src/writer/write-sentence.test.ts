import { describe, expect, it } from 'vitest';
import { checkAnswer } from '../ai/ai-task.js';
import { type SentenceAnswer, type SentenceInput, writeSentence } from './write-sentence.js';

const input: SentenceInput = {
  promise: 'We pass the finance check',
  approvedSentence: 'We pass the finance check.',
  rejectedSentence: null,
  rules: [
    {
      id: 'finance-check',
      title: 'Finance check',
      kind: 'text',
      value: 'One limit',
      oldValue: 'No limits',
      quotes: ['A credit score above 50'],
      limits: [{ id: 'finance-check-1', text: 'A credit score above 50' }],
      otherWay: 'If a limit is not met, an expert looks at the accounts.',
    },
  ],
  failedChecks: [],
  facts: [
    { id: 'credit-score', title: 'Credit score', kind: 'number', value: '62' },
    { id: 'certificate', title: 'Certificate', kind: 'text', value: 'ISO 27001' },
    { id: 'net-assets', title: 'Net assets', kind: 'money', value: '310,000 GBP' },
    { id: 'free-from', title: 'Free from', kind: 'instant', value: '2027-05-15T00:00:00Z' },
  ],
};

const answer: SentenceAnswer = {
  meaning: 'The buyer wants a score above 50 now.',
  sentence: 'Our credit score is {credit-score}.',
  usesOtherWay: false,
  limitFacts: measuredBy('credit-score'),
};

function measuredBy(factId: string): SentenceAnswer['limitFacts'] {
  return [{ limitId: 'finance-check-1', factId }];
}

function problemsOf(change: object, inputChange: Partial<SentenceInput> = {}): string[] {
  const checked = checkAnswer(
    writeSentence,
    { ...input, ...inputChange },
    { ...answer, ...change },
  );
  return checked.kind === 'wrong' ? checked.problems : [];
}

describe('writeSentence', () => {
  it('accepts places for numbers', () => {
    expect(problemsOf({})).toEqual([]);
  });

  it.each([
    ['a typed number', { sentence: 'Our credit score is 62.' }, 'Do not write the number 62'],
    ['an unknown place', { sentence: 'We have {many-awards}.' }, 'no fact or rule with the id'],
    ['a limit without a fact', { limitFacts: [] }, 'must be in limitFacts one time'],
    ['a made up number', { meaning: 'We need a score of 75.' }, '75 in the meaning'],
    ['money for a score', { limitFacts: measuredBy('net-assets') }, 'does not measure'],
    ['another way that nobody needs', { usesOtherWay: true }, 'does not accept another way'],
    ['a text fact for a limit', { limitFacts: measuredBy('certificate') }, 'factId'],
  ])('refuses %s', (_, change, problem) => {
    expect(problemsOf(change)).toEqual([expect.stringContaining(problem)]);
  });

  it('refuses one fact for two limits', () => {
    const [rule] = input.rules;
    const limits = ['finance-check-1', 'finance-check-2'].map((id) => ({ id, text: 'Above 50' }));
    const limitFacts = limits.map(({ id }) => ({ limitId: id, factId: 'credit-score' }));

    expect(problemsOf({ limitFacts }, { rules: rule ? [{ ...rule, limits }] : [] })).toEqual([
      expect.stringContaining('cannot measure two limits'),
    ]);
  });

  it('refuses the sentence that the person did not like', () => {
    expect(problemsOf({}, { rejectedSentence: answer.sentence })).toEqual([
      expect.stringContaining('Write a different one'),
    ]);
  });

  it('accepts a date of a fact in the meaning', () => {
    expect(problemsOf({ meaning: 'Our team is free from 15 May 2027.' })).toEqual([]);
    expect(problemsOf({ meaning: 'Our team is free from 16 May 2027.' })).toHaveLength(1);
  });

  it('accepts another way after a failed check', () => {
    const failedChecks = ['Credit score is 40, it must be above 50'];

    expect(problemsOf({ usesOtherWay: true }, { failedChecks })).toEqual([]);
  });
});
