import type { BidPromise } from '@tender/contract';
import { formatDateTime } from '../text/format';
import styles from './promise-details.module.css';

type SentenceWriterProps = { draft: NonNullable<BidPromise['draft']> };

export function SentenceWriter({ draft }: SentenceWriterProps) {
  const { answeredAt, isSavedAnswer, model } = draft;

  return (
    <p className={styles.writer}>
      {isSavedAnswer ? 'Saved answer of' : 'Written by'} {model}, {formatDateTime(answeredAt)}
    </p>
  );
}
