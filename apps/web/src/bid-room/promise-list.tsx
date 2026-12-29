import type { Bid, BidPromise } from '@tender/contract';
import { toPlainText } from '@tender/text';
import { ChevronRight } from 'lucide-react';
import { Link } from 'react-router';
import { readSources } from '../bid/bid-sources';
import { readAnswerStatus, readHeading } from '../bid/first-draft';
import { StatusLabel } from '../ui/status-label';
import { PromiseIcon } from './promise-icon';
import styles from './promise-list.module.css';

type PromiseListProps = {
  promises: readonly BidPromise[];
  selectedId: string | undefined;
  sources: Pick<Bid, 'facts' | 'rules'>;
};

export function PromiseList({ promises, selectedId, sources }: PromiseListProps) {
  const sourceById = readSources(sources);

  return (
    <ul className={styles.list}>
      {promises.map((promise) => (
        <li key={promise.id}>
          <Link
            aria-current={promise.id === selectedId}
            className={styles.promise}
            preventScrollReset
            to={`?promise=${promise.id}`}
          >
            <PromiseIcon promiseId={promise.id} />
            <span className={styles.title}>{toPlainText(readHeading(promise), sourceById)}</span>
            <StatusLabel kind={readAnswerStatus(promise)} />
            <ChevronRight aria-hidden className={styles.chevron} size={16} />
          </Link>
        </li>
      ))}
    </ul>
  );
}
