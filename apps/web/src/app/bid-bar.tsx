import type { Bid } from '@tender/contract';
import { formatCount, formatDateTime } from '@tender/text';
import { Clock, Download, Folder } from 'lucide-react';
import { isFirstDraftOpen } from '../bid/first-draft';
import { useOtherBidId } from '../bid/bid-address';
import { useBid, useOtherBid } from '../bid/use-bid';
import { ButtonLink } from '../ui/button-link';
import styles from './bid-bar.module.css';

export function BidBar() {
  const otherBidId = useOtherBidId();
  const { bid: loaded } = useOtherBid();
  const example = useBid();
  if (otherBidId && !loaded) {
    return <div className={styles.bar} />;
  }
  const bid = loaded ?? example;
  const { buyer, id, notice, readiness, title } = bid;

  return (
    <div className={styles.bar}>
      <p className={styles.title}>
        <Folder aria-hidden size={16} />
        <strong>
          {title}, {buyer}
        </strong>
      </p>
      <p className={styles.closing}>
        <Clock aria-hidden size={15} />
        Closes {formatDateTime(notice.closesAt)}
      </p>
      <p aria-live="polite" className={styles.readiness} data-is-ready={readiness.isReady}>
        {describeReadiness(bid)}
      </p>
      {readiness.isReady && (
        <div className={styles.download}>
          <ButtonLink download href={`/api/bids/${id}/word`}>
            <Download aria-hidden size={15} />
            Download Word file
          </ButtonLink>
        </div>
      )}
    </div>
  );
}

function describeReadiness(bid: Bid): string {
  const { hasNewerNotice, hasUnreadFile, isReady, openPromises, unansweredRules } = bid.readiness;
  if (isReady) {
    return 'Ready to send';
  }
  if (hasNewerNotice) {
    return 'Not ready: new notice from the buyer';
  }
  if (isFirstDraftOpen(bid)) {
    return `Not ready: ${formatCount(openPromises.length, 'answer')} to approve`;
  }
  if (openPromises.length > 0) {
    return `Not ready: ${formatCount(openPromises.length, 'promise')} to check`;
  }
  if (hasUnreadFile) {
    return 'Not ready: new buyer file to read';
  }
  return `Not ready: ${formatCount(unansweredRules.length, 'rule')} without an answer`;
}
