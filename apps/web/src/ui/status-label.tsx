import type { PromiseStatus } from '@tender/engine';
import styles from './status-label.module.css';

type StatusLabelProps = { kind: PromiseStatus['kind'] };

const labels: Record<PromiseStatus['kind'], string> = {
  broken: 'Broken',
  checkAgain: 'Check again',
  waitingForApproval: 'Needs approval',
  safe: 'Safe',
};

export function StatusLabel({ kind }: StatusLabelProps) {
  return (
    <span className={styles.label} data-status={kind}>
      {labels[kind]}
    </span>
  );
}
