import type { Quote } from '@tender/contract';
import { instant, money, type Source, text, type Value } from '@tender/engine';

export type DemoRule = Source & {
  noticeId: string;
  title: string;
  quotes: readonly Quote[];
};

export const demoTender = {
  id: 'ocds-h6vhtk-07cf3e',
  title: 'Finance system',
  buyer: 'The First Federation Trust',
  firstNoticeId: '117000-2026',
  changeNoticeId: '118818-2026',
};

export const demoRules: readonly DemoRule[] = [
  firstVersion('past-work', 'Past work', text('Up to three examples from schools'), [
    quote(
      'selection-technical',
      'provide up to three relevant contract examples from the past three years from the education sector',
    ),
  ]),
  firstVersion('support-team', 'Support team', text('3% of the marks'), [
    quote('award-quality', 'Quality of People & Support Team 3.0%'),
  ]),
  firstVersion('contract-start', 'Contract start', instant('2027-04-01T00:00:00+01:00'), [
    quote('contract-period', '2027-04-01T00:00:00+01:00'),
  ]),
  firstVersion('sales-limit', 'Yearly sales', text('At least 5 times our price'), [
    quote(
      'selection-economic',
      'a minimum annual turnover of 5 x the Overall contract price submitted',
    ),
  ]),
  firstVersion('quality-and-price', 'Quality and price', text('55% quality, 45% price'), [
    quote('award-quality', 'Quality 55%'),
    quote('award-price', 'Price 45%'),
  ]),
  firstVersion('software-functions', 'Software functions', text('40% of the marks'), [
    quote('award-quality', '(Software Functionality) 40%'),
  ]),
  firstVersion('finance-check', 'Finance check', text('Credit checks and a look at the accounts'), [
    quote(
      'selection-economic',
      'This will incorporate credit checks, a minimum annual turnover of 5 x the Overall contract price submitted, including contract extensions and a financial appraisal.',
    ),
  ]),
  firstVersion('insurance-limit', 'Cyber insurance', money(1_000_000), [
    quote('selection-economic', 'Cyber and Data Protection Insurance = £1m'),
  ]),
  firstVersion('last-day', 'Last day to send', instant('2027-01-22T12:00:00Z'), [
    quote('last-day', '2027-01-22T12:00:00Z'),
  ]),
  secondVersion('quality-and-price', 'Quality and price', text('60% quality, 40% price'), [
    quote('award-quality', 'Quality 60%'),
    quote('award-price', 'Price 40%'),
    quote('message', 'The overall split is now 60% quality and 40% price.'),
  ]),
  secondVersion('software-functions', 'Software functions', text('45% of the marks'), [
    quote('award-quality', '(Software Functionality) 45%'),
  ]),
  secondVersion('finance-check', 'Finance check', text('Five exact limits'), [
    quote('message', 'Tenderers must hold a credit score above 50.'),
    quote('message', 'Current ratio of 1.0 or greater.'),
    quote('message', 'Gearing ratio of 2.0 or lower.'),
    quote('message', 'Profitable, with no minimum profit percentage.'),
    quote('message', 'Positive overall net assets.'),
  ]),
];

function quote(sectionId: string, words: string): Quote {
  return { sectionId, text: words };
}

function firstVersion(id: string, title: string, value: Value, quotes: Quote[]): DemoRule {
  return { id, version: 1, noticeId: demoTender.firstNoticeId, title, value, quotes };
}

function secondVersion(id: string, title: string, value: Value, quotes: Quote[]): DemoRule {
  return { id, version: 2, noticeId: demoTender.changeNoticeId, title, value, quotes };
}
