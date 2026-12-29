import type { LucideIcon } from 'lucide-react';
import { type ReactNode, useId } from 'react';
import styles from './decision-card.module.css';

type DecisionCardProps = {
  actions: ReactNode;
  children: ReactNode;
  error: Error | null;
  Icon: LucideIcon;
  question: string;
  tender: string;
  tone: 'good' | 'open' | 'bad';
};

export function DecisionCard({
  actions,
  children,
  error,
  Icon,
  question,
  tender,
  tone,
}: DecisionCardProps) {
  const headingId = useId();

  return (
    <article aria-labelledby={headingId} className={styles.card} data-tone={tone}>
      <span className={styles.icon}>
        <Icon aria-hidden size={18} strokeWidth={1.9} />
      </span>
      <div className={styles.content}>
        <header>
          <h3 id={headingId}>{question}</h3>
          <p className={styles.tender}>{tender}</p>
        </header>
        {children}
        {error && (
          <p className={styles.error} role="alert">
            {error.message}
          </p>
        )}
        <div className={styles.actions}>{actions}</div>
      </div>
    </article>
  );
}
