import { text } from '@tender/engine';
import { describe, expect, it } from 'vitest';
import type { SavedRule } from '../tenders/tenders.queries.js';
import { withFileRules } from './with-file-rules.js';

function rule(ruleId: string, version: number, words: string): SavedRule {
  return {
    ruleId,
    version,
    noticeId: 'notice',
    title: ruleId,
    value: text(words),
    quotes: [],
    otherWay: null,
  };
}

function versionsOf(rules: readonly SavedRule[]) {
  return rules.map(({ ruleId, value, version }) => [
    ruleId,
    version,
    value.kind === 'text' ? value.text : '',
  ]);
}

describe('withFileRules', () => {
  const first = rule('insurance', 1, 'notice 1');
  const second = rule('insurance', 2, 'notice 2');
  const third = rule('insurance', 3, 'notice 3');

  it('changes nothing without a file', () => {
    expect(withFileRules([first, second], [])).toEqual([first, second]);
  });

  it('puts a rule of a file after the rules that it was compared with', () => {
    const rules = withFileRules([first, second], [rule('insurance', 3, 'file')]);

    expect(versionsOf(rules)).toEqual([
      ['insurance', 1, 'notice 1'],
      ['insurance', 2, 'notice 2'],
      ['insurance', 3, 'file'],
    ]);
  });

  it('never gives one version to two different rules after the next notice', () => {
    const fromFiles = [rule('insurance', 2, 'file 1'), rule('insurance', 4, 'file 2')];

    expect(versionsOf(withFileRules([first, second, third], fromFiles))).toEqual([
      ['insurance', 1, 'notice 1'],
      ['insurance', 2, 'file 1'],
      ['insurance', 3, 'notice 2'],
      ['insurance', 4, 'file 2'],
      ['insurance', 5, 'notice 3'],
    ]);
  });

  it('keeps the other rules as they are', () => {
    const other = rule('price', 2, 'notice 2');

    expect(withFileRules([first, other], [rule('data', 1, 'file')])).toEqual([
      first,
      other,
      rule('data', 1, 'file'),
    ]);
  });
});
