import type { BidPromise } from '@tender/contract';
import type { BidSources } from '../bid/bid-sources';
import { toPlainText } from '../bid/sentence';
import { SentenceText } from '../bid/sentence-text';
import { CopyButton } from '../ui/copy-button';
import styles from './promise-details.module.css';

type SafePromiseProps = { promise: BidPromise; sources: BidSources };

export function SafePromise({ promise, sources }: SafePromiseProps) {
  const { sentence, sourceVersions } = promise.wording;
  const titles = Object.keys(sourceVersions).flatMap(
    (sourceId) => sources.get(sourceId)?.title ?? [],
  );

  return (
    <section className={styles.details}>
      <header>
        <h2>{toPlainText(promise.title, sources)}</h2>
        <p className={styles.meaning} data-is-safe="true">
          Safe. Nothing changed after you approved it.
        </p>
      </header>
      <div className={styles.sentenceHeading}>
        <h3>Your sentence</h3>
        <CopyButton label="Copy the sentence" text={toPlainText(sentence, sources)} />
      </div>
      <blockquote className={styles.sentence}>
        <SentenceText sentence={sentence} sources={sources} />
      </blockquote>
      <p className={styles.uses}>It uses: {titles.join(', ')}.</p>
    </section>
  );
}
