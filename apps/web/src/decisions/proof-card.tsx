import type { MorningDecision, ProofRequest } from '@tender/contract';
import { formatAgo, formatCount, formatDate } from '@tender/text';
import { Gavel } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { ProofForm } from '../proof/proof-form';
import { Button } from '../ui/button';
import { DecisionCard } from './decision-card';
import styles from './proof-card.module.css';
import { useAskForProofs, useGiveProofs } from './use-decide';

type ProofCardProps = { decision: MorningDecision & { kind: 'proof' } };

export function ProofCard({ decision: { bids, request } }: ProofCardProps) {
  const [isWriting, setIsWriting] = useState(false);
  const ask = useAskForProofs();
  const give = useGiveProofs();
  const count = bids.flatMap(({ gaps }) => gaps).length;

  return (
    <DecisionCard
      actions={
        <>
          {!request && (
            <Button
              disabled={ask.isPending}
              kind={isWriting ? 'quiet' : 'main'}
              onClick={() => {
                ask.mutate();
              }}
            >
              {ask.isPending ? 'Asking' : 'Ask our team'}
            </Button>
          )}
          <Button
            aria-expanded={isWriting}
            onClick={() => {
              setIsWriting(!isWriting);
            }}
          >
            I can tell you now
          </Button>
        </>
      }
      error={ask.error ?? give.error}
      Icon={Gavel}
      question={`I need a proof for ${formatCount(count, 'answer')}`}
      tender={bids.length === 1 ? (bids[0]?.tender ?? '') : `In ${formatCount(bids.length, 'bid')}`}
      tone="open"
    >
      {isWriting ? (
        <ProofForm bids={bids} isPending={give.isPending} onGive={give.mutate} />
      ) : (
        <ul className={styles.bids}>
          {bids.map(({ gaps, tender }) => (
            <li key={gaps[0]?.objectionId}>
              <strong>{tender}</strong>
              <span>{gaps.map(({ promise }) => promise).join(', ')}</span>
            </li>
          ))}
        </ul>
      )}
      {request ? (
        <p>
          I asked our team {formatAgo(request.askedAt, new Date())}. They answer on{' '}
          <Link to={`/proof/${request.id}`}>this page</Link>, and then I write the answers.{' '}
          <span className={styles.next}>{describeNext(request)}</span>
        </p>
      ) : (
        <p className={styles.next}>
          I send 1 email with one page for all of it. Then I write the answers, and I ask again if
          nobody answers.
        </p>
      )}
    </DecisionCard>
  );
}

function describeNext({ askAgainAt }: ProofRequest): string {
  return askAgainAt
    ? `No answer until ${formatDate(askAgainAt)}? Then I ask them again.`
    : 'The bids close soon, so I do not ask them again.';
}
