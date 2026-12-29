import { text } from '@tender/engine';
import { expect, it } from 'vitest';
import type { SavedRule } from '../tenders/tenders.queries.js';
import { toFileInput } from './found-rules.js';

function rule(ruleId: string): SavedRule {
  return {
    ruleId,
    version: 1,
    noticeId: 'notice',
    title: ruleId,
    value: text('45%'),
    quotes: [],
    otherWay: null,
  };
}

it('asks the same question about a file when the rules come in another order', () => {
  const pages = [{ number: 1, text: 'Insurance' }];
  const rules = [rule('price'), rule('insurance'), rule('data')];

  expect(toFileInput(rules.toReversed(), pages)).toEqual(toFileInput(rules, pages));
});
