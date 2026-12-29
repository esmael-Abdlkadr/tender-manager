import type { ReactNode } from 'react';
import styles from './guest-page.module.css';

export function GuestPage({ children }: { children: ReactNode }) {
  return (
    <main className={styles.page}>
      <article className={styles.card}>{children}</article>
    </main>
  );
}
