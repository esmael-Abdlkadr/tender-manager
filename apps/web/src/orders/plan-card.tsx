import type { MorningDecision, OrderAction } from '@tender/contract';
import { formatAction, formatAll, formatCount } from '@tender/text';
import { Compass } from 'lucide-react';
import { DecisionCard } from '../decisions/decision-card';
import { Button } from '../ui/button';
import styles from './plan-card.module.css';
import { useAnswerPlan } from './use-orders';

type PlanCardProps = { decision: MorningDecision & { kind: 'plan' } };

export function PlanCard({ decision }: PlanCardProps) {
  const { actions, answer, order, shiftId } = decision;
  const answerPlan = useAnswerPlan(shiftId);
  const count = actions.length;

  return (
    <DecisionCard
      actions={
        <>
          <Button
            disabled={answerPlan.isPending}
            kind="main"
            onClick={() => {
              answerPlan.mutate({ isAccepted: true });
            }}
          >
            {answerPlan.isPending ? 'Working' : `Yes, do ${formatAll(count)}`}
          </Button>
          <Button
            disabled={answerPlan.isPending}
            onClick={() => {
              answerPlan.mutate({ isAccepted: false });
            }}
          >
            No, change nothing
          </Button>
        </>
      }
      error={answerPlan.error}
      Icon={Compass}
      question={`I have a plan with ${formatCount(count, 'step')}. Can I do it?`}
      tender={`You said: “${order}”`}
      tone="good"
    >
      <p className={styles.answer}>{answer}</p>
      <ol className={styles.steps}>
        {actions.map(formatAction).map(({ detail, title }) => (
          <li key={title}>
            <strong>{title}</strong>
            <span>{detail}</span>
          </li>
        ))}
      </ol>
      {actions.some(asksSomebody) && (
        <p className={styles.limit}>
          After the answers I go on, and I can ask our own team by myself. A buyer gets an email
          only after your yes.
        </p>
      )}
    </DecisionCard>
  );
}

function asksSomebody(action: OrderAction): boolean {
  return (
    action.kind === 'saveBid' &&
    action.moves.some((move) => move.kind === 'change' && move.by !== 'us')
  );
}
