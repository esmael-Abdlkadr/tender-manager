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

const finished = {
  promises: [checked('price', 'safe')],
  ruleIds: ['price-rule'],
  hasUnreadFile: false,
  hasNewerNotice: false,
};

describe('bidReadiness', () => {
  it('is ready when every rule has a safe promise', () => {
    expect(bidReadiness(finished).isReady).toBe(true);
  });

  it('lists the promises that are still open', () => {
    const promises = [checked('price', 'checkAgain'), checked('team', 'safe')];

    expect(bidReadiness({ ...finished, promises, ruleIds: ['price-rule', 'team-rule'] })).toEqual({
      isReady: false,
      openPromises: ['price'],
      unansweredRules: [],
      hasUnreadFile: false,
      hasNewerNotice: false,
    });
  });

  it('is not ready when a rule has no promise, even if all promises are safe', () => {
    const readiness = bidReadiness({ ...finished, ruleIds: ['price-rule', 'new-rule'] });

    expect(readiness).toMatchObject({ isReady: false, unansweredRules: ['new-rule'] });
  });

  it.each(['hasUnreadFile', 'hasNewerNotice'])('is not ready when it %s', (problem) => {
    expect(bidReadiness({ ...finished, [problem]: true }).isReady).toBe(false);
  });
});
