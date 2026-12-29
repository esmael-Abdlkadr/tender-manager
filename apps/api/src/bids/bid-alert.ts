import type { Bid, BidPromise } from '@tender/contract';
import type { PromiseStatus } from '@tender/engine';
import { type AlertCause, type EmailText, writeBidAlert } from '@tender/text';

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

function findWorse(before: Bid | null, after: Bid): BidPromise[] {
  const oldSeverity = new Map(
    before?.promises.map(({ id, status }) => [id, severity[status.kind]]),
  );
  return after.promises.filter(
    ({ approvalVersion, id, status }) =>
      approvalVersion > 0 && severity[status.kind] > (oldSeverity.get(id) ?? severity.safe),
  );
}

function writeAlert(
  { buyer, facts, promises, rules, title }: Bid,
  worsePromises: readonly BidPromise[],
  causes: readonly AlertCause[],
  appUrl: string,
): EmailText {
  return writeBidAlert({
    tender: `${title}, ${buyer}`,
    promises: worsePromises,
    safeCount: promises.filter(({ status }) => status.kind === 'safe').length,
    sources: new Map([...rules, ...facts].map((source) => [source.id, source])),
    causes,
    bidUrl: new URL('/bid', appUrl).href,
  });
}
