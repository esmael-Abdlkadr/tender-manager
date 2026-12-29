import type { Shift } from '@tender/contract';
import styles from './last-answer.module.css';

export function LastAnswer({ shift: { answer, order, state } }: { shift: Shift }) {
  return (
    <section aria-label="Your last order" className={styles.talk}>
      <p className={styles.order}>{order}</p>
      <p aria-live="polite" className={styles.answer} data-is-open={answer === null}>
        {answer ?? describeWait(state)}
      </p>
    </section>
  );
}

function describeWait(state: Shift['state']): string {
  return state === 'working'
    ? 'I am working on it. You see every step on the page.'
    : 'I stopped before I had an answer. Nothing changed. Please tell me again.';
}
