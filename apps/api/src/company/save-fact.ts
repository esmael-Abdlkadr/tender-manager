import type { Fact } from '@tender/contract';
import { alertAboutBreaks } from '../bids/bid-alert.js';
import { readOpenBids } from '../bids/bids.queries.js';
import { toBid } from '../bids/saved-bid.js';
import type { Transaction } from '../db/database.js';
import { insertBidEmail } from '../emails/emails.queries.js';
import type { VisitorId } from '../visitors/visitor-id.js';
import { insertFacts } from './company.queries.js';

export async function saveCompanyFact(
  tx: Transaction,
  visitorId: VisitorId,
  old: Fact,
  changed: Fact,
  appUrl: string,
): Promise<void> {
  const before = await readOpenBids(tx, visitorId);
  await insertFacts(tx, visitorId, [changed]);
  const after = new Map((await readOpenBids(tx, visitorId)).map((saved) => [saved.id, saved]));

  const changes = before.flatMap((saved) => {
    const now = after.get(saved.id);
    return now ? [{ before: toBid(saved), after: toBid(now) }] : [];
  });
  const alert = alertAboutBreaks(changes, [{ ...changed, before: old.value }], appUrl);
  if (alert) {
    await insertBidEmail(tx, visitorId, alert.bidId, alert.email);
  }
}
