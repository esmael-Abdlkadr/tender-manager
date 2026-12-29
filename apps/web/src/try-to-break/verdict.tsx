import { formatCount } from '@tender/text';
import glassRing from '../bid-room/agent.webp';
import type { TriedPromise } from './try-bid';
import styles from './verdict.module.css';

export function Verdict({ promises }: { promises: readonly TriedPromise[] }) {
  const countOf = (kind: TriedPromise['status']['kind']) =>
    promises.filter(({ status }) => status.kind === kind).length;
  const brokenCount = countOf('broken');
  const checkCount = countOf('checkAgain');

  return (
    <header className={styles.verdict} data-is-broken={brokenCount > 0}>
      <img alt="" className={styles.ring} height={720} src={glassRing} width={960} />
      <div role="status">
        <h2>
          {brokenCount > 0 ? `${formatCount(brokenCount, 'promise')} broken` : 'Nothing is broken'}
        </h2>
        <p>
          {checkCount > 0
            ? `${formatCount(checkCount, 'promise')} to check again, ${countOf('safe')} safe`
            : `${countOf('safe')} of ${formatCount(promises.length, 'promise')} safe`}
        </p>
      </div>
    </header>
  );
}
