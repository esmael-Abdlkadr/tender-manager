import type { MorningDecision } from '@tender/contract';
import { formatAnswer, formatCount, shortenTitle } from '@tender/text';
import { CircleSlash } from 'lucide-react';
import { useStopBid } from '../bid/use-bid';
import { Button } from '../ui/button';
import { DecisionCard } from './decision-card';
import { ProblemList } from './problem-list';

type StopCardProps = { decision: MorningDecision & { kind: 'stop' } };

export function StopCard({ decision }: StopCardProps) {
  const { bidId, lastAnswer, problems, tender, tried } = decision;
  const stop = useStopBid();

  return (
    <DecisionCard
      actions={
        <Button
          disabled={stop.isPending}
          kind="main"
          onClick={() => {
            stop.mutate(bidId);
          }}
        >
          {stop.isPending ? 'Stopping' : 'Yes, stop this bid'}
        </Button>
      }
      error={stop.error}
      Icon={CircleSlash}
      question="I cannot save this bid. Can I stop it?"
      tender={shortenTitle(tender)}
      tone="bad"
    >
      {lastAnswer && <p>{formatAnswer(lastAnswer)}</p>}
      <ProblemList problems={problems} />
      <p>
        I tried {formatCount(tried, 'way')} and none of them works. Save your time for a better
        tender.
      </p>
    </DecisionCard>
  );
}
