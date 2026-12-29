import { beforeAll, describe, expect, it } from 'vitest';
import { checkAnswer } from '../ai/ai-task.js';
import { readRecordedAnswers } from '../ai/recorded-answers.js';
import { readDemoNotices, readFirstRules } from '../tenders/demo-tender.js';
import { toChangeInput } from './changed-rules.js';
import { type ChangeInput, type ChangeReading, readChange } from './read-change.js';

describe('readChange', () => {
  let input: ChangeInput;
  let reading: ChangeReading;

  beforeAll(async () => {
    const notices = await readDemoNotices();
    input = toChangeInput(readFirstRules(notices), notices.first, notices.change);
    const recorded = (await readRecordedAnswers()).find(({ task }) => task === readChange.name);
    reading = recorded?.answer as ChangeReading;
  });

  const problemsOf = (change: (rules: ChangeReading['rules']) => ChangeReading['rules']) => {
    const checked = checkAnswer(readChange, input, { rules: change(reading.rules) });
    return checked.kind === 'wrong' ? checked.problems : [];
  };
  const withFirstRule = (change: Partial<ChangeReading['rules'][number]>) =>
    problemsOf(([first, ...others]) => (first ? [{ ...first, ...change }, ...others] : []));

  it('accepts the real answer', () => {
    expect(problemsOf((rules) => rules)).toEqual([]);
  });

  it('finds a quote that the buyer never wrote', () => {
    const quote = { sectionId: 'award-quality', text: 'Quality 60 percent', limit: null };

    expect(withFirstRule({ value: '60/40', quotes: [quote] })).toContain(
      '"Quality 60 percent" is not in the section "award-quality".',
    );
  });

  it('finds a value that no quote proves', () => {
    expect(withFirstRule({ value: '70/30' })).toEqual([
      expect.stringMatching(/^70 in the value/),
      expect.stringMatching(/^30 in the value/),
    ]);
  });

  it.each([0, 49])('finds a limit of %i that is not the number of the buyer', (amount) => {
    const problems = problemsOf((rules) =>
      rules.map((rule) => ({
        ...rule,
        quotes: rule.quotes.map((quote) => ({
          ...quote,
          limit: quote.limit && { ...quote.limit, amount },
        })),
      })),
    );

    expect(problems).toHaveLength(amount === 0 ? 3 : 5);
    expect(problems[0]).toMatch(/^The limit is not the number in/);
  });

  it('finds a rule that comes two times', () => {
    expect(problemsOf((rules) => [...rules, ...rules.slice(0, 1)])).toEqual([
      expect.stringMatching(/two times/),
    ]);
  });

  it.each([
    ['a known rule as a new one', 'Finance check'],
    ['the id of a known rule as a new title', 'finance-check'],
  ])('refuses %s', (_, title) => {
    expect(withFirstRule({ ruleId: 'new', title })).toContain(
      `"${title}" is a known rule. Use its id.`,
    );
  });

  it('refuses empty words of the buyer', () => {
    const otherWay = { sectionId: 'message', text: ' ' };

    expect(withFirstRule({ otherWay })).toEqual(['" " is not in the section "message".']);
  });

  it('refuses a rule that does not exist', () => {
    expect(withFirstRule({ ruleId: 'made-up' })).toEqual([expect.stringContaining('ruleId')]);
  });
});
