import { type Check, compare, sentBefore, type SourceId } from '@tender/engine';

export type DemoPromise = {
  id: string;
  title: string;
  answers: readonly SourceId[];
  sentence: string;
  checks: readonly Check[];
};

export const demoPromises: readonly DemoPromise[] = [
  {
    id: 'price',
    title: 'Our price is {price}',
    answers: ['quality-and-price', 'sales-limit'],
    sentence: 'Our price is {price}.',
    checks: [
      compare('yearly-sales', 'atLeast', 'price', 5),
      compare('price', 'atLeast', 'lowest-price'),
    ],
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
