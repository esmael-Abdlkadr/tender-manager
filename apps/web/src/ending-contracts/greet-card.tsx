import type { EndingContract, MorningDecision } from '@tender/contract';
import { formatCount, writeBuyerGreeting } from '@tender/text';
import { Telescope } from 'lucide-react';
import { useState } from 'react';
import { DecisionCard } from '../decisions/decision-card';
import { Button } from '../ui/button';
import { ContractDetails } from './contract-details';
import styles from './greet-card.module.css';
import { useGreet } from './use-greet';

type GreetCardProps = { decision: MorningDecision & { kind: 'greet' } };

export function GreetCard({ decision: { contracts } }: GreetCardProps) {
  const greet = useGreet();
  const [chosenIds, setChosenIds] = useState<ReadonlySet<string>>(new Set());
  const accepted = contracts.filter(({ id }) => chosenIds.has(id));
  const refused = contracts.filter(({ id }) => !chosenIds.has(id));
  const [first] = accepted.length > 0 ? accepted : contracts;

  function toggle(id: string) {
    setChosenIds((ids) => ids.symmetricDifference(new Set([id])));
  }

  return (
    <DecisionCard
      actions={
        <>
          <Button
            disabled={greet.isPending || accepted.length === 0}
            kind="main"
            onClick={() => {
              greet.mutate({ accepted: accepted.map(idOf), refused: refused.map(idOf) });
            }}
          >
            {greet.isPending ? 'Sending' : describeYes(accepted.length)}
          </Button>
          <Button
            disabled={greet.isPending}
            onClick={() => {
              greet.mutate({ accepted: [], refused: contracts.map(idOf) });
            }}
          >
            No, to nobody
          </Button>
          <p className={styles.quiet}>The emails go only to our test inbox.</p>
        </>
      }
      error={greet.error}
      Icon={Telescope}
      question={
        contracts.length === 1
          ? 'This contract ends soon. Can I say hello to the buyer before a new job is posted?'
          : 'These contracts end soon. Can I say hello to the buyers before a new job is posted?'
      }
      tender="It is our kind of work, and I found no open tender for it. The buyers may need a new contract."
      tone="good"
    >
      <ul className={styles.contracts}>
        {contracts.map((contract) => (
          <li key={contract.id}>
            <input
              aria-label={`Say hello to ${contract.buyer}`}
              checked={chosenIds.has(contract.id)}
              onChange={() => {
                toggle(contract.id);
              }}
              type="checkbox"
            />
            <ContractDetails contract={contract} />
          </li>
        ))}
      </ul>
      {first && <Letter contract={first} />}
    </DecisionCard>
  );
}

function Letter({ contract }: { contract: EndingContract }) {
  return (
    <details className={styles.letter}>
      <summary>Read the email to {contract.buyer}</summary>
      <p>{writeBuyerGreeting(contract).body}</p>
    </details>
  );
}

function describeYes(count: number): string {
  return count === 0 ? 'Choose the buyers' : `Yes, say hello to ${formatCount(count, 'buyer')}`;
}

function idOf({ id }: EndingContract): string {
  return id;
}
