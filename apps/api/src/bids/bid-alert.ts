import type { Bid, BidPromise } from '@tender/contract';
import type { PromiseStatus } from '@tender/engine';
import { toTitledSources } from './bid-sources.js';
import { type AlertCause, type EmailText, writeBidAlert, writeManyBidsAlert } from '@tender/text';

const severity: Record<PromiseStatus['kind'], number> = {
  safe: 0,
  waitingForApproval: 1,
  checkAgain: 1,
  broken: 2,
};

export function alertAboutRules(before: Bid | null, after: Bid, appUrl: string): EmailText | null {
  const promises = findWorse(before, after);
  const causes = after.rules.filter((rule) => rule.before !== null);
  return promises.length > 0 ? writeAlert(after, promises, causes, appUrl) : null;
}

export function alertAboutBreak(
  before: Bid,
  after: Bid,
  causes: readonly AlertCause[],
  appUrl: string,
): EmailText | null {
  const promises = findWorse(before, after);
  const isBroken = promises.some(({ status }) => status.kind === 'broken');
  return isBroken ? writeAlert(after, promises, causes, appUrl) : null;
}

export function alertAboutBreaks(
  changes: readonly { before: Bid; after: Bid }[],
  causes: readonly AlertCause[],
  appUrl: string,
): { bidId: string; email: EmailText } | null {
  const breaks = changes.flatMap(({ after, before }) => {
    const email = alertAboutBreak(before, after, causes, appUrl);
    return email
      ? [{ bidId: after.id, bid: after, promises: findWorse(before, after), email }]
      : [];
  });
  const [first, ...others] = breaks;
  if (!first || others.length === 0) {
    return first ?? null;
  }
  const bids = breaks.map(({ bid, promises }) => ({
    tender: `${bid.title}, ${bid.buyer}`,
    closesAt: bid.notice.closesAt,
    promises,
    sources: toTitledSources(bid),
    bidUrl: findBidUrl(bid, appUrl),
  }));
  return { bidId: first.bidId, email: writeManyBidsAlert({ bids, causes }) };
}

export function findBidUrl(
  { id, isExample }: Pick<Bid, 'id' | 'isExample'>,
  appUrl: string,
): string {
  return new URL(isExample ? '/bid' : `/bids/${id}`, appUrl).href;
}

function findWorse(before: Bid | null, after: Bid): BidPromise[] {
  const oldSeverity = new Map(
    before?.promises.map(({ id, status }) => [id, severity[status.kind]]),
  );
  return after.promises.filter(
    ({ approvalVersion, draft, id, status }) =>
      (approvalVersion > 0 || (draft !== null && status.kind === 'broken')) &&
      severity[status.kind] > (oldSeverity.get(id) ?? severity.safe),
  );
}

function writeAlert(
  bid: Bid,
  worsePromises: readonly BidPromise[],
  causes: readonly AlertCause[],
  appUrl: string,
): EmailText {
  const { buyer, promises, title } = bid;
  return writeBidAlert({
    tender: `${title}, ${buyer}`,
    promises: worsePromises,
    safeCount: promises.filter(({ status }) => status.kind === 'safe').length,
    sources: toTitledSources(bid),
    causes,
    bidUrl: findBidUrl(bid, appUrl),
  });
}
