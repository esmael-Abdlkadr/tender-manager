import type { ChangeResult, WayResult } from '@tender/contract';
import { expect, it } from 'vitest';
import { countWay } from './count-way';

const text = { title: 'Insurance', text: 'Insurance of £5m is now needed.' };

function result(change: Partial<WayResult>): WayResult {
  return { hasAnswer: true, found: [], missed: [], falseAlarms: [], withoutProof: [], ...change };
}

function change(agent: WayResult, simple: WayResult): ChangeResult {
  return {
    tenderId: 'ocds-1',
    title: 'School meals',
    buyer: 'Leeds City Council',
    noticeUrl: 'https://example.com/notice',
    group: 'final',
    agent,
    simple,
  };
}

it('counts every tender for one way', () => {
  const changes = [
    change(result({ found: [text, text] }), result({ missed: [text, text] })),
    change(result({ missed: [text], falseAlarms: [text] }), result({ withoutProof: [text] })),
  ];

  expect(countWay(changes, 'agent')).toEqual({
    found: 2,
    missed: 1,
    falseAlarms: 1,
    withoutProof: 0,
  });
  expect(countWay(changes, 'simple')).toEqual({
    found: 0,
    missed: 2,
    falseAlarms: 0,
    withoutProof: 1,
  });
});
