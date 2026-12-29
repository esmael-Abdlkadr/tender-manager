import type { AnswerStatus } from '../bid/first-draft';
import styles from './status-label.module.css';

type StatusLabelProps = { kind: AnswerStatus };

const labels: Record<AnswerStatus, string> = {
  notWritten: 'No answer yet',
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
