import { Link, Outlet } from 'react-router';
import { VisitStatus } from '../visitor/visit-status';
import styles from './layout.module.css';

export function Layout() {
  return (
    <>
      <header className={styles.header}>
        <Link className={styles.name} to="/">
          AI Tender Manager
        </Link>
        <VisitStatus />
      </header>
      <main className={styles.main}>
        <Outlet />
      </main>
    </>
  );
}
