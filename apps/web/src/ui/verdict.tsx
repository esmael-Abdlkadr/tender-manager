import type { ReactNode } from 'react';
import glassRing from './glass-ring.webp';
import styles from './verdict.module.css';

export type VerdictTone = 'good' | 'open' | 'bad';

type VerdictProps = { children: ReactNode; title: string; tone: VerdictTone };

export function Verdict({ children, title, tone }: VerdictProps) {
  return (
    <header className={styles.verdict} data-tone={tone}>
      <img alt="" className={styles.ring} height={720} src={glassRing} width={960} />
      <div role="status">
        <h2>{title}</h2>
        <p>{children}</p>
      </div>
    </header>
  );
}
