import { createHash } from 'node:crypto';
import type { BidDate } from '@tender/contract';
import type { SavedBid } from '../bids/bids.queries.js';
import { currentRules } from '../guard/changed-rules.js';
import { questionDaySectionId } from '../tenders/notice-reader.js';

const kinds: readonly BidDate['kind'][] = ['questions', 'offer', 'start'];
const londonDay = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/London' });

export function listDates({ id: bidId, notice, ruleVersions, tender }: SavedBid): BidDate[] {
  const start = currentRules(ruleVersions).find(({ ruleId }) => ruleId === 'contract-start');
  const lastDay = notice.sections.find(({ id }) => id === questionDaySectionId);
  const times = {
    questions: lastDay?.text,
    offer: notice.closesAt.toISOString(),
    start: start?.value.kind === 'instant' ? start.value.time : undefined,
  };
  return kinds.flatMap((kind) => {
    const time = times[kind];
    return time
      ? [
          {
            id: toDateId(tender.id, kind),
            bidId,
            kind,
            tender: tender.title,
            at: new Date(time).toISOString(),
          },
        ]
      : [];
  });
}

export function listDateIds(tenderId: string): string[] {
  return kinds.map((kind) => toDateId(tenderId, kind));
}

export function isWholeDay({ kind }: BidDate): boolean {
  return kind === 'start';
}

export function toLondonDay(instant: string): string {
  return londonDay.format(new Date(instant));
}

function toDateId(tenderId: string, kind: BidDate['kind']): string {
  return createHash('sha256').update(`${tenderId}:${kind}`).digest('hex').slice(0, 40);
}
