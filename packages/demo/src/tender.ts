import type { Passage, Quote } from '@tender/contract';
import { instant, money, type Source, text, type Value } from '@tender/engine';

export type DemoRule = Source & {
  title: string;
  quotes: readonly Quote[];
  otherWay: Passage | null;
};

export const demoTender = {
  id: 'ocds-h6vhtk-07cf3e',
  title: 'Finance system',
  buyer: 'The First Federation Trust',
  firstNoticeId: '117000-2026',
  changeNoticeId: '118818-2026',
};

export const demoRules: readonly DemoRule[] = [
  rule('past-work', 'Past work', text('Up to three examples from schools'), [
    quote(
      'selection-technical',
      'provide up to three relevant contract examples from the past three years from the education sector',
    ),
  ]),
  rule('support-team', 'Support team', text('3% of the marks'), [
    quote('award-quality', 'Quality of People & Support Team 3.0%'),
  ]),
  rule('contract-start', 'Contract start', instant('2027-04-01T00:00:00+01:00'), [
    quote('contract-period', '2027-04-01T00:00:00+01:00'),
  ]),
  rule('sales-limit', 'Yearly sales', text('At least 5 times our price'), [
    quote(
      'selection-economic',
      'a minimum annual turnover of 5 x the Overall contract price submitted',
    ),
  ]),
  rule('quality-and-price', 'Quality and price', text('55/45'), [
    quote('award-quality', 'Quality 55%'),
    quote('award-price', 'Price 45%'),
  ]),
  rule('software-functions', 'Software functions', text('40%'), [
    quote('award-quality', '(Software Functionality) 40%'),
  ]),
  rule('finance-check', 'Finance check', text('No limits'), [
    quote(
      'selection-economic',
      'This will incorporate credit checks, a minimum annual turnover of 5 x the Overall contract price submitted, including contract extensions and a financial appraisal.',
    ),
  ]),
  {
    ...rule('insurance-limit', 'Cyber insurance', money(1_000_000), [
      quote('selection-economic', 'Cyber and Data Protection Insurance = £1m'),
    ]),
    otherWay: {
      sectionId: 'selection-economic',
      text: 'can commit to obtain, prior to the award of the contract, the levels of insurance cover indicated below',
    },
  },
  rule('last-day', 'Last day to send', instant('2027-01-22T12:00:00Z'), [
    quote('last-day', '2027-01-22T12:00:00Z'),
  ]),
];

function quote(sectionId: string, words: string): Quote {
  return { sectionId, text: words, limit: null };
}

function rule(id: string, title: string, value: Value, quotes: Quote[]): DemoRule {
  return { id, version: 1, title, value, quotes, otherWay: null };
}
