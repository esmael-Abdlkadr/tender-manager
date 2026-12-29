import { formatCount, shortenTitle } from '@tender/text';
import { ArrowRight, LifeBuoy } from 'lucide-react';
import { Link } from 'react-router';
import { useMorning } from '../decisions/use-morning';
import styles from './broken-bids.module.css';

export function BrokenBids() {
  const { morning } = useMorning();
  const broken = morning?.bids.filter(
    ({ brokenCount, isStopped }) => brokenCount > 0 && !isStopped,
  );
  const canSave = morning?.decisions.some(({ kind }) => kind === 'rescue');

  return (
    <div className={styles.place} role="status">
      {broken && broken.length > 0 && (
        <div className={styles.news}>
          <LifeBuoy aria-hidden size={18} />
          <p>
            <strong>
              {formatCount(broken.length, 'bid')} {broken.length === 1 ? 'is' : 'are'} broken now:
            </strong>{' '}
            {broken.map(({ title }) => shortenTitle(title)).join(', ')}.{' '}
            {canSave &&
              `I already looked for a way to save ${broken.length === 1 ? 'it' : 'them'}.`}
          </p>
          <Link to="/today">
            See my plan
            <ArrowRight aria-hidden size={15} />
          </Link>
        </div>
      )}
    </div>
  );
}
