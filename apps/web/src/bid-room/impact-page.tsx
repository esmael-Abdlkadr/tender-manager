import { formatDay } from '@tender/text';
import { ArrowLeftRight, ShieldAlert, ShieldCheck } from 'lucide-react';
import { showsFirstDraft } from '../bid/first-draft';
import { isSafe } from '../bid/buyer-change';
import { FirstDraft } from './first-draft';
import { ImpactMap } from './impact-map';
import styles from './impact-page.module.css';
import { NewRules } from './new-rules';
import { PromiseList } from './promise-list';
import { useBidRoom } from './use-bid-room';

export function ImpactPage() {
  const { bid, change, selectedId } = useBidRoom();
  if (showsFirstDraft(bid)) {
    return (
      <>
        <FirstDraft bid={bid} selectedId={selectedId} />
        <NewRules bid={bid} />
      </>
    );
  }
  const areOthersSafe = change.otherPromises.every(isSafe);
  const ShieldIcon = areOthersSafe ? ShieldCheck : ShieldAlert;

  return (
    <>
      <section aria-labelledby="buyer-change" className={styles.change}>
        <header className={styles.heading}>
          <span className={styles.icon}>
            <ArrowLeftRight aria-hidden size={15} />
          </span>
          <h2 id="buyer-change">The buyer changed the rules</h2>
          <a href={bid.notice.url} rel="noreferrer" target="_blank">
            {formatDay(bid.notice.publishedAt)}
          </a>
        </header>
        <ImpactMap change={change} selectedId={selectedId} sources={bid} />
        {bid.unexplainedChanges.length > 0 && (
          <p className={styles.unexplained} role="note">
            Also changed, please read it yourself:{' '}
            {bid.unexplainedChanges.map(({ title }) => title).join(', ')}
          </p>
        )}
      </section>

      <NewRules bid={bid} />

      <section aria-labelledby="other-promises" className={styles.others}>
        <header className={styles.heading} data-is-safe={areOthersSafe}>
          <ShieldIcon aria-hidden size={19} />
          <h2 id="other-promises">{areOthersSafe ? 'Stayed safe' : 'Other promises'}</h2>
          <span className={styles.count}>{change.otherPromises.length}</span>
        </header>
        <PromiseList promises={change.otherPromises} selectedId={selectedId} sources={bid} />
      </section>

      <p className={styles.note}>
        The tender and the buyer’s notices are real. The company facts are test data.
      </p>
    </>
  );
}
