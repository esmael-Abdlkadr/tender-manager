import type { MorningDecision } from '@tender/contract';
import { GreetCard } from '../ending-contracts/greet-card';
import { PlanCard } from '../orders/plan-card';
import { AnswerCard } from './answer-card';
import { ApproveCard } from './approve-card';
import { ClashCard } from './clash-card';
import styles from './decision-list.module.css';
import { ProofCard } from './proof-card';
import { RescueCard } from './rescue-card';
import { StopCard } from './stop-card';

type DecisionListProps = {
  decisions: readonly MorningDecision[];
  exampleId: string | undefined;
};

export function DecisionList({ decisions, exampleId }: DecisionListProps) {
  return (
    <ul className={styles.list}>
      {decisions.map((decision) => (
        <li key={keyOf(decision)}>
          <Decision decision={decision} exampleId={exampleId} />
        </li>
      ))}
    </ul>
  );
}

type DecisionProps = { decision: MorningDecision; exampleId: string | undefined };

function Decision({ decision, exampleId }: DecisionProps) {
  switch (decision.kind) {
    case 'plan':
      return <PlanCard decision={decision} />;
    case 'rescue':
      return <RescueCard decision={decision} />;
    case 'stop':
      return <StopCard decision={decision} />;
    case 'answer':
      return <AnswerCard decision={decision} />;
    case 'clash':
      return <ClashCard decision={decision} />;
    case 'approve':
      return <ApproveCard decision={decision} exampleId={exampleId} />;
    case 'greet':
      return <GreetCard decision={decision} />;
    case 'proof':
      return <ProofCard decision={decision} />;
  }
}

function keyOf(decision: MorningDecision): string {
  switch (decision.kind) {
    case 'plan':
      return decision.shiftId;
    case 'approve':
    case 'greet':
    case 'proof':
      return decision.kind;
    case 'answer':
      return decision.question.id;
    case 'clash':
      return `clash-${decision.first.bidId}-${decision.second.bidId}`;
    case 'rescue':
    case 'stop':
      return `${decision.kind}-${decision.bidId}`;
  }
}
