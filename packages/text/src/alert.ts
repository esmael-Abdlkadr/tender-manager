import type { Decision, PromiseStatus, Value } from '@tender/engine';
import { formatCount, formatDateTime, formatDay } from './format.js';
import { formatReason, formatValue, type TitledSources } from './format-value.js';
import { toPlainText } from './plain-text.js';

export type EmailText = { subject: string; body: string };

export type AlertCause = { title: string; before: Value | null; value: Value };

export type BidAlert = {
  tender: string;
  promises: readonly { title: string; status: PromiseStatus }[];
  safeCount: number;
  sources: TitledSources;
  causes: readonly AlertCause[];
  bidUrl: string;
};

export type ManyBidsAlert = {
  causes: readonly AlertCause[];
  bids: readonly (Pick<BidAlert, 'tender' | 'promises' | 'sources' | 'bidUrl'> & {
    closesAt: string;
  })[];
};

export type NoticeAlert = {
  tender: string;
  publishedAt: string;
  causes: readonly AlertCause[] | null;
  noticeUrl: string;
  bidUrl: string;
};

export type ScoutAlert = {
  tenders: readonly {
    title: string;
    buyer: string;
    closesAt: string;
    decision: Decision;
    reasons: readonly string[];
  }[];
  todayUrl: string;
};

const decisionWords: Record<Decision, string> = {
  bid: 'Bid',
  bidIf: 'Bid if…',
  readFile: 'Read the file first',
  notRead: 'Not read yet',
  doNotBid: 'Do not bid',
};

export function formatDecision(decision: Decision): string {
  return decisionWords[decision];
}

export function writeBidAlert(alert: BidAlert): EmailText {
  const { bidUrl, causes, promises, safeCount, sources, tender } = alert;
  const brokenCount = promises.filter(({ status }) => status.kind === 'broken').length;
  const news =
    brokenCount > 0
      ? `${formatCount(brokenCount, 'promise')} broken`
      : `${formatCount(promises.length, 'promise')} to check`;

  return {
    subject: `${news}: ${tender}`,
    body: joinParts([
      'Hello,',
      toList('This changed:', causes.map(formatCause)),
      toList(
        'Please look at:',
        promises.map((promise) => describePromise(promise, sources)),
      ),
      `Still safe: ${formatCount(safeCount, 'other promise')}. The buyer does not know about this.`,
      `Open the bid: ${bidUrl}`,
    ]),
  };
}

export function writeManyBidsAlert({ bids, causes }: ManyBidsAlert): EmailText {
  return {
    subject: `One change breaks ${formatCount(bids.length, 'bid')}: ${causes.map(({ title }) => title).join(', ')}`,
    body: joinParts([
      'Hello,',
      toList('This changed:', causes.map(formatCause)),
      ...bids.map(({ bidUrl, closesAt, promises, sources, tender }) =>
        [
          toList(
            `${tender}. Closes ${formatDateTime(closesAt)}.`,
            promises.map((promise) => describePromise(promise, sources)),
          ),
          `Open the bid: ${bidUrl}`,
        ].join('\n'),
      ),
      'The buyers do not know about this.',
    ]),
  };
}

export function writeNoticeAlert(alert: NoticeAlert): EmailText {
  const { bidUrl, causes, noticeUrl, publishedAt, tender } = alert;

  return {
    subject: `New notice from the buyer: ${tender}`,
    body: joinParts([
      'Hello,',
      `The buyer published a new notice on ${formatDay(publishedAt)}.`,
      describeReading(causes),
      `Read the notice: ${noticeUrl}`,
      `Open the bid: ${bidUrl}`,
    ]),
  };
}

const mostInEmail = 5;

export function writeScoutAlert({ tenders, todayUrl }: ScoutAlert): EmailText {
  return {
    subject: `${formatCount(tenders.length, 'new tender')} for your goal`,
    body: joinParts([
      'Hello,',
      ...tenders
        .slice(0, mostInEmail)
        .map(({ buyer, closesAt, decision, reasons, title }) =>
          toList(
            `${title}, ${buyer}. Closes ${formatDateTime(closesAt)}.\n${formatDecision(decision)}`,
            reasons,
          ),
        ),
      ...(tenders.length > mostInEmail
        ? [`${tenders.length - mostInEmail} more are on the page.`]
        : []),
      `See the exact rules: ${todayUrl}`,
    ]),
  };
}

function describePromise(
  { status, title }: BidAlert['promises'][number],
  sources: TitledSources,
): string {
  const reasons = status.reasons.map((reason) => formatReason(reason, sources)).join(' ');
  return `${toPlainText(title, sources)}. ${status.kind === 'broken' ? 'Broken: ' : ''}${reasons}`;
}

function describeReading(causes: readonly AlertCause[] | null): string {
  if (!causes) {
    return 'The agent could not read it yet and tries again every 30 minutes. Please open it yourself.';
  }
  return causes.length === 0
    ? 'The agent read it and found no changed rule.'
    : toList('These rules changed:', causes.map(formatCause));
}

function formatCause({ before, title, value }: AlertCause): string {
  return `${title}: ${before ? `${formatValue(before)} → ` : ''}${formatValue(value)}`;
}

function toList(title: string, items: readonly string[]): string {
  return [title, ...items.map((item) => `- ${item}`)].join('\n');
}

function joinParts(parts: readonly string[]): string {
  return [...parts, 'Tender Manager'].join('\n\n');
}
