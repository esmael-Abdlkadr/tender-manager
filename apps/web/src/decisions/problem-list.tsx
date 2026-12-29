import { CircleAlert } from 'lucide-react';
import styles from './problem-list.module.css';

type ProblemListProps = { problems: readonly { promise: string; reason: string }[] };

export function ProblemList({ problems }: ProblemListProps) {
  return (
    <ul className={styles.problems}>
      {problems.map(({ promise, reason }) => (
        <li key={promise}>
          <CircleAlert aria-hidden size={16} />
          <p>
            <strong>{promise}</strong> {reason}
          </p>
        </li>
      ))}
    </ul>
  );
}
