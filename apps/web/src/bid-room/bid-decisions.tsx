import type { MorningDecision } from '@tender/contract';
import { DecisionList } from '../decisions/decision-list';
import { useMorning } from '../decisions/use-morning';

export function BidDecisions({ bidId }: { bidId: string }) {
  const { morning } = useMorning();
  const decisions = morning?.decisions.filter((decision) => concerns(decision, bidId));
  return decisions && decisions.length > 0 ? (
    <DecisionList decisions={decisions} exampleId={undefined} />
  ) : null;
}

function concerns(decision: MorningDecision, bidId: string): boolean {
  switch (decision.kind) {
    case 'plan':
    case 'approve':
    case 'greet':
    case 'proof':
      return false;
    case 'clash':
      return decision.first.bidId === bidId || decision.second.bidId === bidId;
    case 'answer':
    case 'rescue':
    case 'stop':
      return decision.bidId === bidId;
  }
}
