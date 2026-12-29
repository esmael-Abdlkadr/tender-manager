import { splitSentence } from '@tender/engine';
import { formatPlace } from '@tender/text';
import type { BidSources } from './bid-sources';
import styles from './sentence-text.module.css';

type SentenceTextProps = { sentence: string; sources: BidSources };

export function SentenceText({ sentence, sources }: SentenceTextProps) {
  return splitSentence(sentence).map((part, index) =>
    part.kind === 'text' ? (
      part.text
    ) : (
      <mark className={styles.fact} key={index} title={sources.get(part.sourceId)?.title}>
        {formatPlace(part.sourceId, sources)}
      </mark>
    ),
  );
}
