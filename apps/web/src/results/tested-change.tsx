import type { ChangedText, ChangeResult, WayResult } from '@tender/contract';
import { formatCount } from '@tender/text';
import styles from './tested-change.module.css';

export function TestedChange({ change }: { change: ChangeResult }) {
  const { agent, buyer, noticeUrl, simple, title } = change;

  return (
    <article className={styles.change}>
      <header className={styles.heading}>
        <div>
          <h3>{title}</h3>
          <p>{buyer}</p>
        </div>
        <a href={noticeUrl} rel="noreferrer" target="_blank">
          Open the notice
        </a>
      </header>
      <div className={styles.ways}>
        <WayDetails name="Our agent" result={agent} />
        <WayDetails name="One simple question" result={simple} />
      </div>
    </article>
  );
}

function WayDetails({ name, result }: { name: string; result: WayResult }) {
  const { falseAlarms, found, hasAnswer, missed, withoutProof } = result;
  const hasMistakes = missed.length + falseAlarms.length + withoutProof.length > 0;

  return (
    <section>
      <h4>{name}</h4>
      <p>
        {found.length} of {formatCount(found.length + missed.length, 'important change')} found.
        {hasAnswer && !hasMistakes && ' No mistakes.'}
        {!hasAnswer && ' It gave no answer that passed our checks.'}
      </p>
      <Mistakes name="Missed" texts={missed} />
      <Mistakes name="Wrong alarm" texts={falseAlarms} />
      <Mistakes name="The buyer never wrote this" texts={withoutProof} />
    </section>
  );
}

function Mistakes({ name, texts }: { name: string; texts: readonly ChangedText[] }) {
  return texts.map(({ text, title }, index) => (
    <details className={styles.mistake} key={index}>
      <summary>
        {name}: {title}
      </summary>
      <blockquote>{text}</blockquote>
    </details>
  ));
}
