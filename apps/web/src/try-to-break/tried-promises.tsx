import { formatReason } from '@tender/text';
import type { BidSources } from '../bid/bid-sources';
import { PromiseIcon } from '../bid-room/promise-icon';
import { StatusLabel } from '../ui/status-label';
import styles from './tried-promises.module.css';
import type { TriedPromise } from './try-bid';

type TriedPromisesProps = { promises: readonly TriedPromise[]; sources: BidSources };

export function TriedPromises({ promises, sources }: TriedPromisesProps) {
  return (
    <ul className={styles.list}>
      {promises.map(({ id, otherWay, status, title }) => (
        <li className={styles.promise} data-status={status.kind} key={id}>
          <PromiseIcon promiseId={id} />
          <h3>{title}</h3>
          <StatusLabel kind={status.kind} />
          {status.kind !== 'safe' && (
            <div className={styles.why}>
              {status.reasons.map((reason) => (
                <p key={JSON.stringify(reason)}>{formatReason(reason, sources)}</p>
              ))}
              {otherWay && (
                <p className={styles.otherWay}>
                  The buyer accepts another way: <q>{otherWay}</q>
                </p>
              )}
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}
