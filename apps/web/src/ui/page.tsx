import type { ReactNode } from 'react';
import styles from './page.module.css';

type PageProps = { title: string; intro: ReactNode; children?: ReactNode };

export function Page({ title, intro, children }: PageProps) {
  return (
    <div className={styles.page}>
      <header>
        <h1>{title}</h1>
        <p className={styles.intro}>{intro}</p>
      </header>
      {children}
    </div>
  );
}
