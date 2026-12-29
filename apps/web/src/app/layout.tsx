import { Building2, ChartNoAxesColumn, FileText, Layers, Radar, Zap } from 'lucide-react';
import { Link, NavLink, Outlet, useLocation } from 'react-router';
import { BidBar } from './bid-bar';
import styles from './layout.module.css';
import { Logo } from './logo';
import { ServerStatus } from './server-status';

export function Layout() {
  const [, section] = useLocation().pathname.split('/');

  return (
    <div className={styles.app}>
      <header className={styles.menu}>
        <Link className={styles.brand} to="/">
          <Logo />
          Tender Manager
        </Link>
        <nav aria-label="Main" className={styles.links}>
          <NavLink to="/today">
            <Radar aria-hidden size={17} />
            Today
          </NavLink>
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
          <NavLink to="/try-to-break">
            <Zap aria-hidden size={17} />
            Try to break it
          </NavLink>
          <NavLink to="/results">
            <ChartNoAxesColumn aria-hidden size={17} />
            Results
          </NavLink>
        </nav>
        <div className={styles.status}>
          <ServerStatus />
        </div>
      </header>
      <BidBar />
      <main className={styles.main} key={section}>
        <Outlet />
      </main>
    </div>
  );
}
