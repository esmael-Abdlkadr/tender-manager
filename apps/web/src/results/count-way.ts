import type { ChangeResult } from '@tender/contract';

export type Way = 'agent' | 'simple';

export type WayCount = {
  found: number;
  missed: number;
  falseAlarms: number;
  withoutProof: number;
};

export function countWay(changes: readonly ChangeResult[], way: Way): WayCount {
  const results = changes.map((change) => change[way]);
  return {
    found: results.flatMap(({ found }) => found).length,
    missed: results.flatMap(({ missed }) => missed).length,
    falseAlarms: results.flatMap(({ falseAlarms }) => falseAlarms).length,
    withoutProof: results.flatMap(({ withoutProof }) => withoutProof).length,
  };
}
