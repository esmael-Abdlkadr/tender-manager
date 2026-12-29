import { describe, expect, it } from 'vitest';
import { bidReadiness, type CheckedPromise } from './bid-readiness.js';
import type { PromiseStatus } from './promise-status.js';

function checked(id: string, kind: PromiseStatus['kind']): CheckedPromise {
  return {
    id,
    wording: { sentence: '', checks: [], sourceVersions: { [`${id}-rule`]: 1 } },
    status: { kind, reasons: [] },
  };
}

describe('bidReadiness', () => {
  it('is ready when every rule has a safe promise', () => {
    expect(bidReadiness([checked('price', 'safe')], ['price-rule']).isReady).toBe(true);
  });

  it('lists the promises that are still open', () => {
    const promises = [checked('price', 'checkAgain'), checked('team', 'safe')];

    expect(bidReadiness(promises, ['price-rule', 'team-rule'])).toEqual({
      isReady: false,
      openPromises: ['price'],
      unansweredRules: [],
    });
  });

  it('is not ready when a rule has no promise, even if all promises are safe', () => {
    expect(bidReadiness([checked('price', 'safe')], ['price-rule', 'new-rule'])).toEqual({
      isReady: false,
      openPromises: [],
      unansweredRules: ['new-rule'],
    });
  });
});
