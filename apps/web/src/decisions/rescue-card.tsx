import type { MorningDecision, PlanMove } from '@tender/contract';
import { formatAnswer, formatCount, formatMove, shortenTitle } from '@tender/text';
import { LifeBuoy } from 'lucide-react';
import { useId, useState } from 'react';
import { useStopBid } from '../bid/use-bid';
import { Button } from '../ui/button';
import { DecisionCard } from './decision-card';
import { ProblemList } from './problem-list';
import styles from './rescue-card.module.css';
import { useDecide } from './use-decide';

const mostPlans = 3;

type RescueCardProps = { decision: MorningDecision & { kind: 'rescue' } };

export function RescueCard({ decision }: RescueCardProps) {
  const { bidId, lastAnswer, problems, tender } = decision;
  const plans = decision.plans.slice(0, mostPlans);
  const [others = []] = plans.map(({ alsoSaves }) => alsoSaves);
  const isShared = others.length > 0;
  const [chosenId, setChosenId] = useState(plans[0]?.id);
  const plan = plans.find(({ id }) => id === chosenId) ?? plans[0];
  const groupName = useId();
  const decide = useDecide();
  const stop = useStopBid();
  const isBusy = decide.isPending || stop.isPending;

  return (
    <DecisionCard
      actions={
        <>
          <Button
            disabled={isBusy || !plan}
            kind="main"
            onClick={() => {
              if (plan) {
                decide.mutate({ bidId, path: 'rescue', body: { planId: plan.id } });
              }
            }}
          >
            {decide.isPending ? 'Working' : 'Yes, do it'}
          </Button>
          <Button
            disabled={isBusy}
            onClick={() => {
              stop.mutate(bidId);
            }}
          >
            Stop this bid
          </Button>
          {plan && <p className={styles.result}>{describeResult(plan.moves)}</p>}
        </>
      }
      error={decide.error ?? stop.error}
      Icon={LifeBuoy}
      question={
        isShared
          ? `${others.length + 1} bids are broken. One yes can save ${others.length === 1 ? 'both' : 'all of them'}.`
          : 'This bid is broken. I found a way to save it. Can I do it?'
      }
      tender={[tender, ...others].map(shortenTitle).join(' and ')}
      tone="bad"
    >
      {lastAnswer && <p>{formatAnswer(lastAnswer)} So I looked again.</p>}
      <ProblemList problems={problems} />
      <fieldset className={styles.plans}>
        <legend>{describeSearch(decision)}</legend>
        {plans.map(({ alsoSaves, id, moves }) => (
          <label className={styles.plan} key={id}>
            <input
              checked={id === plan?.id}
              name={groupName}
              onChange={() => {
                setChosenId(id);
              }}
              type="radio"
            />
            <span>
              {moves.map((move) => (
                <span className={styles.move} key={formatMove(move)}>
                  {formatMove(move)}
                </span>
              ))}
              {isShared && (
                <small className={styles.saves}>
                  Saves {formatCount(alsoSaves.length + 1, 'bid')}
                </small>
              )}
            </span>
          </label>
        ))}
      </fieldset>
    </DecisionCard>
  );
}

function describeSearch({ plans, tried }: RescueCardProps['decision']): string {
  const works = plans.length === 1 ? 'Only 1 works' : `${plans.length} of them work`;
  return `I tried ${formatCount(tried, 'way')} and checked every promise again. ${works}.`;
}

function describeResult(moves: readonly PlanMove[]): string {
  const asks = moves.filter((move) => move.kind === 'change' && move.by !== 'us').length;
  if (asks > 0) {
    return `I send ${formatCount(asks, 'email')}. After the answer I go on, and I can ask our own team by myself.`;
  }
  return moves.some(({ kind }) => kind === 'otherWay')
    ? 'I change the sentence in the bid.'
    : 'I change the bid and check it again.';
}
