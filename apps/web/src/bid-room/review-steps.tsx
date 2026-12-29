import { Check, Ellipsis } from 'lucide-react';
import { type BuyerChange, isSafe } from '../bid/buyer-change';
import { formatCount } from '../text/format';
import styles from './review-steps.module.css';

type ReviewStepsProps = { change: BuyerChange; promiseCount: number };

export function ReviewSteps({ change, promiseCount }: ReviewStepsProps) {
  const openCount = change.hitPromises.filter((promise) => !isSafe(promise)).length;
  const steps = [
    { title: 'Read the buyer’s message', isDone: true },
    { title: `Found ${formatCount(change.rules.length, 'changed rule')}`, isDone: true },
    { title: `Checked ${formatCount(promiseCount, 'promise')}`, isDone: true },
    {
      title:
        openCount === 0
          ? 'You approved every new answer'
          : `Waiting for you: ${formatCount(openCount, 'answer')}`,
      isDone: openCount === 0,
    },
  ];

  return (
    <ol className={styles.steps}>
      {steps.map(({ isDone, title }, index) => (
        <li className={styles.step} data-is-done={isDone} key={index} style={{ '--order': index }}>
          <span className={styles.mark}>
            {isDone ? <Check aria-label="Done" size={13} /> : <Ellipsis aria-hidden size={13} />}
          </span>
          {title}
        </li>
      ))}
    </ol>
  );
}
