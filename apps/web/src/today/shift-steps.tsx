import type { ShiftAgent, ShiftStep } from '@tender/contract';
import {
  Compass,
  Gavel,
  LifeBuoy,
  type LucideIcon,
  PenLine,
  Radar,
  ShieldCheck,
  Trophy,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import styles from './shift-steps.module.css';

const agents: Record<ShiftAgent, { Icon: LucideIcon; name: string }> = {
  planner: { Icon: Compass, name: 'Planner' },
  finder: { Icon: Radar, name: 'Finder' },
  researcher: { Icon: Trophy, name: 'Researcher' },
  writer: { Icon: PenLine, name: 'Writer' },
  buyer: { Icon: Gavel, name: 'Plays the buyer' },
  guard: { Icon: ShieldCheck, name: 'Guard' },
  rescuer: { Icon: LifeBuoy, name: 'Rescuer' },
};

const crew: readonly { agent: ShiftAgent; job: string }[] = [
  { agent: 'planner', job: 'Takes any order, tries it on a copy, and makes a plan.' },
  { agent: 'finder', job: 'Finds new public tenders and says no to the bad ones.' },
  {
    agent: 'researcher',
    job: 'Looks up who won jobs like this before, and which contracts end soon.',
  },
  { agent: 'writer', job: 'Starts a bid for each good one and writes the answers.' },
  { agent: 'buyer', job: 'Reads our bid like the buyer and looks for reasons to say no.' },
  { agent: 'guard', job: 'Checks every promise in every bid, alone and together.' },
  { agent: 'rescuer', job: 'Tries many ways to save a broken bid, and keeps the ones that work.' },
];

const mostLines = 6;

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
        {detail && <Detail lines={detail.split('\n')} />}
      </div>
    </li>
  );
}

function Detail({ lines }: { lines: readonly string[] }) {
  const shown = lines.length > mostLines ? lines.slice(0, mostLines - 1) : lines;
  const folded = lines.slice(shown.length);

  return (
    <>
      <Lines lines={shown} />
      {folded.length > 0 && (
        <details>
          <summary>Show {folded.length} more</summary>
          <Lines lines={folded} />
        </details>
      )}
    </>
  );
}

function Lines({ lines }: { lines: readonly string[] }) {
  return lines.map((line) => <p key={line}>{line}</p>);
}
