import type { ReactNode } from 'react';
import styles from './split-page.module.css';

type SplitPageProps = {
  action?: ReactNode;
  children: ReactNode;
  isSideOpen: boolean;
  side: ReactNode;
  title: string;
};

export function SplitPage({ action, children, isSideOpen, side, title }: SplitPageProps) {
  return (
    <div className={styles.page} data-is-side-open={isSideOpen}>
      <div className={styles.work}>
        <header className={styles.heading}>
          <h1>{title}</h1>
          {action}
        </header>
        {children}
      </div>
      {side}
    </div>
  );
}
