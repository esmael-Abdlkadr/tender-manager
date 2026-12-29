import type { Bid } from '@tender/contract';
import { Clock, Folder } from 'lucide-react';
import { useBid } from '../bid/use-bid';
import { formatCount, formatDateTime } from '../text/format';
import styles from './bid-bar.module.css';

export function BidBar() {
  const { buyer, notice, readiness, title } = useBid();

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
        {describeReadiness(readiness)}
      </p>
    </div>
  );
}

function describeReadiness({ isReady, openPromises, unansweredRules }: Bid['readiness']): string {
  if (isReady) {
    return 'Ready to send';
  }
  return openPromises.length > 0
    ? `Not ready: ${formatCount(openPromises.length, 'promise')} to check`
    : `Not ready: ${formatCount(unansweredRules.length, 'rule')} without an answer`;
}
