import { describe, expect, it } from 'vitest';
import { planFollowUp } from './follow-up.js';

const day = (date: string) => new Date(`2027-01-${date}T09:00:00Z`);
const closesAt = day('22');

describe('planFollowUp', () => {
  it('asks the team again after 2 days, and waits longer every time', () => {
    const question = { helper: 'team', askedAt: day('02') } as const;
    expect(planFollowUp({ ...question, remindedAt: null }, closesAt)).toEqual({
      kind: 'askAgain',
      at: day('04').toISOString(),
    });
    expect(planFollowUp({ ...question, remindedAt: day('04') }, closesAt)).toEqual({
      kind: 'askAgain',
      at: day('08').toISOString(),
    });
  });

  it('stops 3 days before the last day, so there is time for another way', () => {
    const question = { helper: 'team', askedAt: day('02'), remindedAt: day('08') } as const;
    expect(planFollowUp(question, closesAt)).toEqual({
      kind: 'giveUp',
      at: day('19').toISOString(),
    });
  });

  it('never reminds a buyer', () => {
    const question = { helper: 'buyer', askedAt: day('02'), remindedAt: null } as const;
    expect(planFollowUp(question, closesAt).kind).toBe('giveUp');
  });

  it('waits one day for an answer to a late question', () => {
    const question = { helper: 'team', askedAt: day('20'), remindedAt: null } as const;
    expect(planFollowUp(question, closesAt)).toEqual({
      kind: 'giveUp',
      at: day('21').toISOString(),
    });
  });
});
