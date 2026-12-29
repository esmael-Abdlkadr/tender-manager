import { Check, Ellipsis } from 'lucide-react';
import styles from './agent-steps.module.css';

export type AgentStep = { title: string; state: 'done' | 'active' | 'waiting' };

export function AgentSteps({ steps }: { steps: readonly AgentStep[] }) {
  return (
    <ol className={styles.steps}>
      {steps.map(({ state, title }, index) => (
        <li className={styles.step} data-state={state} key={index} style={{ '--order': index }}>
          <span className={styles.mark}>
            {state === 'done' ? (
              <Check aria-label="Done" size={13} />
            ) : (
              <Ellipsis aria-hidden size={13} />
            )}
          </span>
          {title}
        </li>
      ))}
    </ol>
  );
}
