import type { MorningDecision } from '@tender/contract';
import { formatCount, formatDate, shortenTitle } from '@tender/text';
import { CalendarClock } from 'lucide-react';
import { useStopBid } from '../bid/use-bid';
import { Button } from '../ui/button';
import { ClashTimeline } from './clash-timeline';
import { DecisionCard } from './decision-card';
import { useDecide } from './use-decide';

type ClashCardProps = { decision: MorningDecision & { kind: 'clash' } };

export function ClashCard({ decision }: ClashCardProps) {
  const { canAsk, first, laterStart, neededWeeks, second } = decision;
  const decide = useDecide();
  const stop = useStopBid();
  const isBusy = decide.isPending || stop.isPending;

  return (
    <DecisionCard
      actions={
        <>
          {canAsk && (
            <Button
              disabled={isBusy}
              kind="main"
              onClick={() => {
                decide.mutate({
                  bidId: second.bidId,
                  path: 'later-start',
                  body: { startsAt: laterStart },
                });
              }}
            >
              {decide.isPending ? 'Asking' : `Yes, ask to start on ${formatDate(laterStart)}`}
            </Button>
          )}
          <Button
            disabled={isBusy}
            onClick={() => {
              stop.mutate(second.bidId);
            }}
          >
            Stop the second bid
          </Button>
        </>
      }
      error={decide.error ?? stop.error}
      Icon={CalendarClock}
      question="If we win both, the same team starts two projects. Can I ask the second buyer to wait?"
      tender={`${shortenTitle(first.tender)} and ${shortenTitle(second.tender)}`}
      tone="open"
    >
      <p>
        Every bid is fine alone. Together they are not: our team needs{' '}
        {formatCount(neededWeeks, 'week')} between two starts.
      </p>
      <ClashTimeline decision={decision} />
    </DecisionCard>
  );
}
