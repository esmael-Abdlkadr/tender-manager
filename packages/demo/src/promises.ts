import { type Check, compare, money, number, sentBefore, type SourceId } from '@tender/engine';

export type DemoWording = {
  answers: readonly SourceId[];
  sentence: string;
  checks: readonly Check[];
};

export type DemoPromise = DemoWording & { id: string; title: string };

export type DemoDraft = DemoWording & { promiseId: string; meaning: string };

const priceChecks = [
  compare('yearly-sales', 'atLeast', 'price', 5),
  compare('price', 'atLeast', 'lowest-price'),
];

export const demoPromises: readonly DemoPromise[] = [
  {
    id: 'price',
    title: 'Our price is {price}',
    answers: ['quality-and-price', 'sales-limit'],
    sentence: 'Our price is {price}.',
    checks: priceChecks,
  },
  {
    id: 'functions',
    title: 'Our software has all needed functions',
    answers: ['software-functions', 'function-list'],
    sentence: 'Our software has all needed functions.',
    checks: [],
  },
  {
    id: 'finance',
    title: 'We pass the finance check',
    answers: ['finance-check'],
    sentence: 'We pass the finance check.',
    checks: [],
  },
  {
    id: 'past-work',
    title: 'We did this work for a school group',
    answers: ['past-work'],
    sentence: 'We did this work before: {past-project}.',
    checks: [],
  },
  {
    id: 'team',
    title: 'Our team of {team-size} supports you',
    answers: ['support-team'],
    sentence: 'Our team of {team-size} supports you.',
    checks: [],
  },
  {
    id: 'start',
    title: 'We start on {contract-start}',
    answers: ['contract-start'],
    sentence: 'We start on {contract-start}.',
    checks: [compare('contract-start', 'atLeast', 'team-free-from')],
  },
  {
    id: 'insurance',
    title: 'We have the cyber insurance',
    answers: ['insurance-limit'],
    sentence: 'Our cyber insurance covers {cyber-insurance}.',
    checks: [compare('cyber-insurance', 'atLeast', 'insurance-limit')],
  },
  {
    id: 'deadline',
    title: 'We send the bid on time',
    answers: ['last-day'],
    sentence: 'We send the bid before {last-day}.',
    checks: [sentBefore('last-day')],
  },
];

export const demoDrafts: readonly DemoDraft[] = [
  {
    promiseId: 'price',
    meaning:
      'Price is worth less now. A lower price wins fewer marks than before, so we can keep ours.',
    answers: ['quality-and-price', 'sales-limit'],
    sentence: 'Our price is {price}.',
    checks: priceChecks,
  },
  {
    promiseId: 'functions',
    meaning: 'This answer is worth more now, so it needs clear proof.',
    answers: ['software-functions'],
    sentence: 'Our software has all needed functions. The full list is attached: {function-list}.',
    checks: [],
  },
  {
    promiseId: 'finance',
    meaning:
      'The buyer now gives five exact limits. They are only in the message, not in the notice.',
    answers: ['finance-check'],
    sentence:
      'We pass all five finance limits. Our credit score is {credit-score}, our current ratio is {current-ratio} and our gearing ratio is {gearing-ratio}. We made a profit of {profit} and our net assets are {net-assets}.',
    checks: [
      compare('credit-score', 'above', number(50)),
      compare('current-ratio', 'atLeast', number(1)),
      compare('gearing-ratio', 'atMost', number(2)),
      compare('profit', 'above', money(0)),
      compare('net-assets', 'above', money(0)),
    ],
  },
];
