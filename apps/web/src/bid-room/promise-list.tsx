import type { Bid, BidPromise } from '@tender/contract';
import { ChevronRight } from 'lucide-react';
import { Link } from 'react-router';
import { readSources } from '../bid/bid-sources';
import { toPlainText } from '../bid/sentence';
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
      {promises.map(({ id, status, title }) => (
        <li key={id}>
          <Link
            aria-current={id === selectedId}
            className={styles.promise}
            preventScrollReset
            to={`?promise=${id}`}
          >
            <PromiseIcon promiseId={id} />
            <span className={styles.title}>{toPlainText(title, sourceById)}</span>
            <StatusLabel kind={status.kind} />
            <ChevronRight aria-hidden className={styles.chevron} size={16} />
          </Link>
        </li>
      ))}
    </ul>
  );
}
