import { describe, expect, it } from 'vitest';
import { checkAnswer } from '../ai/ai-task.js';
import { findUnprovenAnswers } from './find-unproven-answers.js';
import { type AnswersInput, writeAnswers } from './write-answers.js';

const input: AnswersInput = {
  questions: [
    { id: 'team', question: 'Who will support us?', rules: [] },
    {
      id: 'start',
      question: 'When can you start?',
      rules: [
        {
          id: 'contract-start',
          title: 'Contract start',
          kind: 'instant',
          value: '2027-04-01T00:00:00+01:00',
          quotes: ['2027-04-01T00:00:00+01:00'],
        },
      ],
    },
  ],
  facts: [{ id: 'team-size', title: 'Team size', kind: 'number', value: '6' }],
};

const team = { questionId: 'team', meaning: '', sentence: 'Our {team-size} people support you.' };
const start = { questionId: 'start', meaning: '', sentence: 'We start on {contract-start}.' };

function problemsOf(...answers: object[]): string[] {
  const checked = checkAnswer(writeAnswers, input, { answers });
  return checked.kind === 'wrong' ? checked.problems : [];
}

describe('writeAnswers', () => {
  it('accepts one answer for each question', () => {
    expect(problemsOf(team, start)).toEqual([]);
  });

  it.each([
    ['a question without an answer', [team], 'The question "start" must have one answer.'],
    ['two answers for one question', [team, team, start], '"team" must have one answer'],
    ['a typed number', [{ ...team, sentence: 'Our 6 people.' }, start], 'team: Do not write'],
    ['an unknown place', [{ ...team, sentence: '{awards}' }, start], 'no fact or rule with the id'],
    [
      'a place of another question',
      [{ ...team, sentence: 'From {contract-start}.' }, start],
      'team: There is no fact or rule with the id "contract-start"',
    ],
    ['an empty sentence', [{ ...team, sentence: ' ' }, start], 'Too small'],
    ['a place in the meaning', [{ ...team, meaning: 'We are {team-size}.' }, start], 'the place'],
    ['a made up number', [{ ...team, meaning: 'It is worth 9%.' }, start], '9 in the meaning'],
    ['an unknown question', [team, { ...start, questionId: 'price' }], 'Invalid option'],
  ])('refuses %s', (_, answers, problem) => {
    expect(problemsOf(...answers).join('\n')).toContain(problem);
  });
});

describe('findUnprovenAnswers', () => {
  const answers = [
    { questionId: 'team', text: 'Our 6 people support you day and night.' },
    { questionId: 'start', text: 'We start on 1 April.' },
  ];

  it.each([
    ['words of the answer', { questionId: 'team', words: 'day and night' }, 'answered'],
    ['words of another answer', { questionId: 'start', words: 'day and night' }, 'wrong'],
    ['words that nobody wrote', { questionId: 'team', words: 'every day' }, 'wrong'],
  ])('checks %s', (_, unproven, kind) => {
    const checked = checkAnswer(
      findUnprovenAnswers,
      { answers, facts: [], passedChecks: [] },
      { unproven: [unproven] },
    );
    expect(checked.kind).toBe(kind);
  });
});
