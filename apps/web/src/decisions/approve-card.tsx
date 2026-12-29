import type { MorningDecision } from '@tender/contract';
import { formatCount, shortenTitle } from '@tender/text';
import { Check, ListChecks } from 'lucide-react';
import { Link } from 'react-router';
import { Button } from '../ui/button';
import styles from './approve-card.module.css';
import { DecisionCard } from './decision-card';
import { useApproveBids } from './use-decide';

type ApproveCardProps = {
  decision: MorningDecision & { kind: 'approve' };
  exampleId: string | undefined;
};

export function ApproveCard({ decision, exampleId }: ApproveCardProps) {
  const { bids } = decision;
  const approve = useApproveBids();
  const count = bids.reduce((sum, { sentences }) => sum + sentences.length, 0);
  const sentences = formatCount(count, 'sentence');

  return (
    <DecisionCard
      actions={
        <Button
          disabled={approve.isPending}
          kind="main"
          onClick={() => {
            approve.mutate(bids);
          }}
        >
          {approve.isPending ? 'Saving' : `Yes, approve ${sentences}`}
        </Button>
      }
      error={approve.error}
      Icon={ListChecks}
      question={`${sentences} ready. Can I put ${count === 1 ? 'it' : 'them'} in ${bids.length === 1 ? 'the bid' : `${bids.length} bids`}?`}
      tender="Code compared every number and date here with the buyers’ rules."
      tone="good"
    >
      <ul className={styles.bids}>
        {bids.map(({ bidId, sentences: ready, tender }) => (
          <li key={bidId}>
            <Link to={bidId === exampleId ? '/bid' : `/bids/${bidId}`}>{shortenTitle(tender)}</Link>
            <ul className={styles.sentences}>
              {ready.map(({ promise, text }) => (
                <li key={promise}>
                  <Check aria-label="Checked by code" size={15} strokeWidth={2.5} />
                  {text}
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
    </DecisionCard>
  );
}
