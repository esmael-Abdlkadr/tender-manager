import { Building2, FileText, Layers } from 'lucide-react';
import { Link, NavLink, Outlet } from 'react-router';
import { VisitStatus } from '../visitor/visit-status';
import { BidBar } from './bid-bar';
import styles from './layout.module.css';
import { Logo } from './logo';

export function Layout() {
  return (
    <div className={styles.app}>
      <header className={styles.menu}>
        <Link className={styles.brand} to="/">
          <Logo />
          Tender Manager
        </Link>
        <nav aria-label="Main" className={styles.links}>
          <NavLink to="/bid">
            <Layers aria-hidden size={17} />
            Bid room
          </NavLink>
          <NavLink to="/documents">
            <FileText aria-hidden size={17} />
            Buyer documents
          </NavLink>
          <NavLink to="/facts">
            <Building2 aria-hidden size={17} />
            Company facts
          </NavLink>
        </nav>
        <div className={styles.status}>
          <VisitStatus />
        </div>
      </header>
      <BidBar />
      <main className={styles.main}>
        <Outlet />
      </main>
    </div>
  );
}
