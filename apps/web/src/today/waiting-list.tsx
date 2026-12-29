import type { Bid } from '@tender/contract';
import { toPlainText } from '@tender/text';
import { ChevronRight, FilePlus2, FileText, Megaphone } from 'lucide-react';
import { Link } from 'react-router';
import { readSources } from '../bid/bid-sources';
import { isSafe } from '../bid/buyer-change';
import { PromiseIcon } from '../bid-room/promise-icon';
import { StatusLabel } from '../ui/status-label';
import styles from './waiting-list.module.css';

export function WaitingList({ bid }: { bid: Bid }) {
  const { promises, readiness, rules } = bid;
  const sources = readSources(bid);
  const openPromises = promises.filter((promise) => !isSafe(promise));
  const newRules = rules.filter(({ id }) => readiness.unansweredRules.includes(id));

  if (readiness.isReady) {
    return <p className={styles.nothing}>Nothing waits for you. The bid is ready to send.</p>;
  }
  return (
    <section className={styles.waiting}>
      <h2>Waiting for you</h2>
      <ul>
        {readiness.hasNewerNotice && (
          <li>
            <Link to="/bid">
              <Megaphone aria-hidden size={17} />
              <span className={styles.title}>The buyer published a new notice</span>
              <ChevronRight aria-hidden className={styles.arrow} size={16} />
            </Link>
          </li>
        )}
        {openPromises.map(({ id, status, title }) => (
          <li key={id}>
            <Link to={`/bid?promise=${id}`}>
              <PromiseIcon promiseId={id} />
              <span className={styles.title}>{toPlainText(title, sources)}</span>
              <StatusLabel kind={status.kind} />
              <ChevronRight aria-hidden className={styles.arrow} size={16} />
            </Link>
          </li>
        ))}
        {newRules.map(({ id, title }) => (
          <li key={id}>
            <Link to="/bid">
              <FilePlus2 aria-hidden size={17} />
              <span className={styles.title}>Answer a new rule: {title}</span>
              <ChevronRight aria-hidden className={styles.arrow} size={16} />
            </Link>
          </li>
        ))}
        {readiness.hasUnreadFile && (
          <li>
            <Link to="/documents">
              <FileText aria-hidden size={17} />
              <span className={styles.title}>Read the new buyer file</span>
              <ChevronRight aria-hidden className={styles.arrow} size={16} />
            </Link>
          </li>
        )}
      </ul>
    </section>
  );
}
