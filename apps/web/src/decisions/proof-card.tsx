import type { MorningDecision } from '@tender/contract';
import { formatCount, shortenTitle } from '@tender/text';
import { Gavel } from 'lucide-react';
import { type SubmitEvent, useState } from 'react';
import { Button } from '../ui/button';
import { DecisionCard } from './decision-card';
import styles from './proof-card.module.css';
import { useDecide } from './use-decide';

type ProofDecision = MorningDecision & { kind: 'proof' };
type ProofCardProps = { decision: ProofDecision };

export function ProofCard({ decision }: ProofCardProps) {
  const { bidId, gaps, tender } = decision;

  return (
    <DecisionCard
      actions={null}
      error={null}
      Icon={Gavel}
      question={`I need a proof for ${formatCount(gaps.length, 'answer')}`}
      tender={shortenTitle(tender)}
      tone="open"
    >
      <ul className={styles.gaps}>
        {gaps.map((gap) => (
          <Gap bidId={bidId} gap={gap} key={gap.objectionId} />
        ))}
      </ul>
    </DecisionCard>
  );
}

type GapProps = { bidId: string; gap: ProofDecision['gaps'][number] };

function Gap({ bidId, gap }: GapProps) {
  const { objectionId, promise, reason } = gap;
  const [words, setWords] = useState('');
  const decide = useDecide();

  function handleSubmit(event: SubmitEvent) {
    event.preventDefault();
    decide.mutate({ bidId, path: `objections/${objectionId}/proof`, body: { words } });
  }

  return (
    <li>
      <p className={styles.promise}>{promise}</p>
      <p className={styles.reason}>{reason}</p>
      <form className={styles.form} onSubmit={handleSubmit}>
        <input
          aria-label={`A proof for: ${promise}`}
          maxLength={300}
          onChange={({ currentTarget }) => {
            setWords(currentTarget.value);
          }}
          placeholder="One true line about our work"
          value={words}
        />
        <Button disabled={words.trim() === '' || decide.isPending} type="submit">
          {decide.isPending ? 'Sending' : 'Use it'}
        </Button>
      </form>
      {decide.isError && (
        <p className={styles.error} role="alert">
          {decide.error.message}
        </p>
      )}
    </li>
  );
}
