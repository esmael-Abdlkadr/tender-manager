import { type CheckResult, runCheck, type Wording } from '@tender/engine';
import { Check, CircleAlert, CornerDownRight, type LucideIcon } from 'lucide-react';
import type { BidSources } from '../bid/bid-sources';
import { formatRequirement, formatValue } from '../bid/format-value';
import styles from './evidence.module.css';

const marks: Record<CheckResult, { Icon: LucideIcon; label: string }> = {
  passed: { Icon: Check, label: 'Passed' },
  excused: { Icon: CornerDownRight, label: 'Another way' },
  failed: { Icon: CircleAlert, label: 'Not passed' },
  cannotCompare: { Icon: CircleAlert, label: 'Not passed' },
};

type EvidenceProps = { now: Date; sources: BidSources; wording: Wording };

export function Evidence({ now, sources, wording }: EvidenceProps) {
  if (wording.checks.length === 0) {
    return null;
  }

  return (
    <ul aria-label="Checks" className={styles.checks}>
      {wording.checks.map((check) => {
        const source = sources.get(check.kind === 'deadline' ? check.deadline : check.left);
        const result = runCheck(check, sources, now);
        const { Icon, label } = marks[result];
        return (
          <li data-result={result} key={JSON.stringify(check)}>
            <Icon aria-label={label} size={14} strokeWidth={2.25} />
            <span>
              {source?.title} <strong>{source && formatValue(source.value)}</strong>
            </span>
            <small>
              {result === 'excused' ? 'another way is allowed' : formatRequirement(check, sources)}
            </small>
          </li>
        );
      })}
    </ul>
  );
}
