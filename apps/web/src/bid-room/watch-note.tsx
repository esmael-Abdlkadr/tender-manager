import type { Bid } from '@tender/contract';
import { formatAgo, formatDay } from '@tender/text';
import { useNavigate } from 'react-router';
import { useBidPath } from '../bid/bid-address';
import { useTakeNotice } from '../bid/use-bid';
import { Button } from '../ui/button';
import styles from './watch-note.module.css';

export function WatchNote({ watch }: { watch: Bid['watch'] }) {
  const takeNotice = useTakeNotice();
  const navigate = useNavigate();
  const bidPath = useBidPath();
  const { checkedAt, newerNotice } = watch;

  if (!newerNotice) {
    return (
      <p className={styles.quiet}>
        {checkedAt
          ? `Checked on Find a Tender ${formatAgo(checkedAt, new Date())}. Nothing new.`
          : 'The agent checks Find a Tender every 30 minutes.'}
      </p>
    );
  }

  const { id, isRead, publishedAt, url } = newerNotice;
  return (
    <section aria-label="New notice" className={styles.news}>
      <p>
        <strong>The buyer published a new notice on {formatDay(publishedAt)}.</strong>{' '}
        {isRead
          ? 'The agent read it. Use it to see which promises it hits.'
          : 'The agent did not read it yet. Please open it yourself.'}
      </p>
      {takeNotice.isError && (
        <p className={styles.error} role="alert">
          {takeNotice.error.message}
        </p>
      )}
      <div className={styles.actions}>
        {isRead && (
          <Button
            disabled={takeNotice.isPending}
            kind="main"
            onClick={() => {
              void navigate(bidPath);
              takeNotice.mutate(id);
            }}
          >
            Use it in this bid
          </Button>
        )}
        <a href={url} rel="noreferrer" target="_blank">
          Open the notice
        </a>
      </div>
    </section>
  );
}
