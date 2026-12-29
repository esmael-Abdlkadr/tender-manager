import type { BidSummary } from '@tender/contract';
import { formatDate, formatTimeLeft } from '@tender/text';
import { ChevronRight } from 'lucide-react';
import { Link } from 'react-router';
import styles from './bid-list.module.css';

export function BidList({ bids }: { bids: readonly BidSummary[] }) {
  return (
    <section aria-labelledby="bids" className={styles.bids}>
      <h2 id="bids">Your bids</h2>
      <ul>
        {bids.map((bid) => (
          <li data-is-stopped={bid.isStopped} key={bid.id}>
            <Link to={bid.isExample ? '/bid' : `/bids/${bid.id}`}>
              <span className={styles.name}>
                <strong>{bid.title}</strong>
                <small>{bid.buyer}</small>
              </span>
              <PromiseBar bid={bid} />
              <span className={styles.time}>
                {bid.isStopped ? 'Stopped' : formatTimeLeft(bid.closesAt, new Date())}
                {bid.startsAt && <small>Starts {formatDate(bid.startsAt)}</small>}
              </span>
              <ChevronRight aria-hidden className={styles.arrow} size={16} />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

function PromiseBar({ bid }: { bid: BidSummary }) {
  const { brokenCount, isReady, openCount, safeCount } = bid;
  const parts = [
    { count: safeCount, kind: 'safe', words: `${safeCount} safe` },
    { count: openCount, kind: 'open', words: `${openCount} to check` },
    { count: brokenCount, kind: 'broken', words: `${brokenCount} broken` },
  ].filter(({ count }) => count > 0);

  return (
    <span className={styles.promises}>
      <span aria-hidden className={styles.bar}>
        {parts.map(({ count, kind }) => (
          <span data-kind={kind} key={kind} style={{ '--count': count }} />
        ))}
      </span>
      <small>{isReady ? 'Ready to send' : parts.map(({ words }) => words).join(', ')}</small>
    </span>
  );
}
