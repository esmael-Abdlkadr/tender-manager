import { describe, expect, it } from 'vitest';
import { compareSections, type Section } from './compare-sections.js';

function section(id: string, text: string): Section {
  return { id, title: id, text };
}

describe('compareSections', () => {
  it('ignores a section where only the spaces changed', () => {
    const before = [section('finance', 'Send the accounts.\nTwo years. ')];
    const after = [section('finance', 'Send  the accounts. Two\u00a0years.')];

    expect(compareSections(before, after)).toEqual([]);
  });

  it('finds changed, added and removed sections', () => {
    const before = [section('marks', '55 / 45'), section('visit', 'Come and see us')];
    const after = [section('marks', '60 / 40'), section('message', 'We changed the marks')];

    expect(compareSections(before, after)).toEqual([
      { id: 'marks', title: 'marks', before: '55 / 45', after: '60 / 40' },
      { id: 'message', title: 'message', before: null, after: 'We changed the marks' },
      { id: 'visit', title: 'visit', before: 'Come and see us', after: null },
    ]);
  });
});
