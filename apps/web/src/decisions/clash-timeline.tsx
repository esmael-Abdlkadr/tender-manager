import type { MorningDecision } from '@tender/contract';
import { formatDate } from '@tender/text';
import styles from './clash-timeline.module.css';

type ClashTimelineProps = {
  decision: Pick<
    MorningDecision & { kind: 'clash' },
    'first' | 'laterStart' | 'neededWeeks' | 'second'
  >;
};

export function ClashTimeline({ decision }: ClashTimelineProps) {
  const { first, laterStart, second } = decision;
  const start = Date.parse(first.startsAt);
  const share = (Date.parse(second.startsAt) - start) / (Date.parse(laterStart) - start);

  return (
    <ol className={styles.timeline} style={{ '--share': share }}>
      <li className={styles.first}>
        <strong>{formatDate(first.startsAt)}</strong>
        <span>{first.buyer}</span>
      </li>
      <li className={styles.second}>
        <strong>{formatDate(second.startsAt)}</strong>
        <span>{second.buyer}</span>
      </li>
      <li className={styles.later}>
        <strong>{formatDate(laterStart)}</strong>
        <span>The team is free again</span>
      </li>
    </ol>
  );
}
