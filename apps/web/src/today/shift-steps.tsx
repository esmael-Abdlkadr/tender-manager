import type { ShiftAgent, ShiftStep } from '@tender/contract';
import { Gavel, LifeBuoy, type LucideIcon, PenLine, Radar, ShieldCheck } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import styles from './shift-steps.module.css';

const agents: Record<ShiftAgent, { Icon: LucideIcon; name: string }> = {
  finder: { Icon: Radar, name: 'Finder' },
  writer: { Icon: PenLine, name: 'Writer' },
  buyer: { Icon: Gavel, name: 'Plays the buyer' },
  guard: { Icon: ShieldCheck, name: 'Guard' },
  rescuer: { Icon: LifeBuoy, name: 'Rescuer' },
};

const crew: readonly { agent: ShiftAgent; job: string }[] = [
  { agent: 'finder', job: 'Finds new public tenders and says no to the bad ones.' },
  { agent: 'writer', job: 'Starts a bid for each good one and writes the answers.' },
  { agent: 'buyer', job: 'Reads our bid like the buyer and looks for reasons to say no.' },
  { agent: 'guard', job: 'Checks every promise in every bid, alone and together.' },
  { agent: 'rescuer', job: 'Tries many ways to save a broken bid, and keeps the ones that work.' },
];

type ShiftStepsProps = { steps: readonly ShiftStep[] };

export function ShiftSteps({ steps }: ShiftStepsProps) {
  const list = useRef<HTMLOListElement>(null);
  const [firstCount] = useState(steps.length);
  const count = steps.length;

  useEffect(() => {
    if (count > firstCount) {
      list.current?.scrollTo({ top: list.current.scrollHeight, behavior: 'smooth' });
    }
  }, [count, firstCount]);

  if (count === 0) {
    return (
      <ol className={styles.steps}>
        {crew.map(({ agent, job }) => (
          <Step agent={agent} detail={job} key={agent} words={agents[agent].name} />
        ))}
      </ol>
    );
  }
  return (
    <ol aria-label="What the agent did" className={styles.steps} ref={list} tabIndex={0}>
      {steps.map(({ agent, detail, id, words }) => (
        <Step agent={agent} detail={detail} key={id} name={agents[agent].name} words={words} />
      ))}
    </ol>
  );
}

type StepProps = Pick<ShiftStep, 'agent' | 'detail' | 'words'> & { name?: string };

function Step({ agent, detail, name, words }: StepProps) {
  const { Icon } = agents[agent];

  return (
    <li className={styles.step} data-agent={agent}>
      <span className={styles.icon}>
        <Icon aria-hidden size={14} strokeWidth={2} />
      </span>
      <div>
        {name && <span className={styles.name}>{name}</span>}
        <strong>{words}</strong>
        {detail?.split('\n').map((line) => (
          <p key={line}>{line}</p>
        ))}
      </div>
    </li>
  );
}
