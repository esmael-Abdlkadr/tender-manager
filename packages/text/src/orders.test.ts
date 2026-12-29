import { instant, money } from '@tender/engine';
import { describe, expect, it } from 'vitest';
import { formatAction, formatAll } from './orders.js';

describe('the steps of a plan', () => {
  it('are written in simple words', () => {
    const tender = 'Provision of Financial Management System';
    expect(
      [
        formatAction({
          kind: 'changeFact',
          title: 'Team is free from',
          before: instant('2027-03-01T00:00:00Z'),
          after: instant('2027-06-01T00:00:00Z'),
        }),
        formatAction({
          kind: 'changePrice',
          tender,
          before: money(230_000),
          after: money(215_000),
        }),
        formatAction({ kind: 'stopBid', tender }),
        formatAction({
          kind: 'startBid',
          tender: 'Website',
          buyer: 'Durham County Council',
          closesAt: '2027-01-27T10:00:00Z',
        }),
        formatAction({ kind: 'remember', rule: 'We do not work for schools.' }),
        formatAction({ kind: 'changeBudget', before: money(500_000), after: money(300_000) }),
      ].map(({ detail, title }) => `${title} | ${detail}`),
    ).toMatchInlineSnapshot(`
      [
        "Change “Team is free from” | From 1 March 2027 to 1 June 2027",
        "Change our price: Provision of Financial Management System | From 230,000 GBP to 215,000 GBP",
        "Stop the bid: Provision of Financial Management System | We do not send it",
        "Start a bid: Website | Durham County Council. It closes on 27 January 2027",
        "Remember it for every night | We do not work for schools.",
        "Look only at tenders up to 300,000 GBP | Before, it was 500,000 GBP",
      ]
    `);
  });

  it('are counted like a person does', () => {
    expect([1, 2, 3].map(formatAll)).toEqual(['it', 'both', 'all 3']);
  });
});
