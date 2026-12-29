import type { JudgedRule } from '@tender/contract';
import { Check, CircleAlert, CircleHelp, CornerDownRight, type LucideIcon } from 'lucide-react';
import styles from './tender-rules.module.css';

const marks: Record<JudgedRule['result'], { Icon: LucideIcon; label: string }> = {
  met: { Icon: Check, label: 'Met' },
  path: { Icon: CornerDownRight, label: 'Possible' },
  notMet: { Icon: CircleAlert, label: 'Not met' },
  unknown: { Icon: CircleHelp, label: 'Not known' },
};

export function TenderRules({ rules }: { rules: readonly JudgedRule[] }) {
  if (rules.length === 0) {
    return null;
  }
  return (
    <ul aria-label="Strict rules" className={styles.rules}>
      {rules.map(({ actual, advice, quote, requirement, result, title }) => {
        const { Icon, label } = marks[result];
        return (
          <li data-result={result} key={title}>
            <Icon aria-label={label} size={16} strokeWidth={2.25} />
            <h4>{title}</h4>
            {actual && <strong>{actual}</strong>}
            <div className={styles.why}>
              {requirement && <p>{requirement}</p>}
              {advice && <p className={styles.advice}>{advice}</p>}
              {quote && <blockquote>{quote}</blockquote>}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
