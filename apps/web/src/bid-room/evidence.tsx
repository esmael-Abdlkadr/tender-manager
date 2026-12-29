import { runCheck, type Wording } from '@tender/engine';
import { Check, CircleAlert } from 'lucide-react';
import type { BidSources } from '../bid/bid-sources';
import { formatRequirement, formatValue } from '../bid/format-value';
import styles from './evidence.module.css';

type EvidenceProps = { now: Date; sources: BidSources; wording: Wording };

export function Evidence({ now, sources, wording }: EvidenceProps) {
  if (wording.checks.length === 0) {
    return null;
  }

  return (
    <ul aria-label="Checks" className={styles.checks}>
      {wording.checks.map((check) => {
        const source = sources.get(check.kind === 'deadline' ? check.deadline : check.left);
        const hasPassed = runCheck(check, sources, now) === 'passed';
        const Icon = hasPassed ? Check : CircleAlert;
        return (
          <li data-has-passed={hasPassed} key={JSON.stringify(check)}>
            <Icon aria-label={hasPassed ? 'Passed' : 'Not passed'} size={14} strokeWidth={2.25} />
            <span>
              {source?.title} <strong>{source && formatValue(source.value)}</strong>
            </span>
            <small>{formatRequirement(check, sources)}</small>
          </li>
        );
      })}
    </ul>
  );
}
