import { describe, expect, it } from 'vitest';
import { drawConnections } from './connections';

const items = (...ids: string[]) => ids.map((id) => ({ id }));

describe('drawConnections', () => {
  it('draws a straight line between cards at the same height', () => {
    expect(drawConnections(items('rule'), items('promise'), 80, () => true)).toEqual([
      { fromId: 'rule', toId: 'promise', path: 'M0 40H100' },
    ]);
  });

  it('starts and ends in the middle of each card', () => {
    const paths = drawConnections(items('notice'), items('a', 'b'), 80, () => true).map(
      ({ path }) => path,
    );

    expect(paths).toEqual(['M0 40C50 40 50 20 100 20', 'M0 40C50 40 50 60 100 60']);
  });

  it('leaves out cards that do not belong together', () => {
    const connections = drawConnections(
      items('a', 'b'),
      items('a', 'b'),
      80,
      (from, to) => from.id === to.id,
    );

    expect(connections.map(({ fromId, toId }) => [fromId, toId])).toEqual([
      ['a', 'a'],
      ['b', 'b'],
    ]);
  });
});
