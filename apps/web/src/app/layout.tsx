import { Building2, ChartNoAxesColumn, FileText, Layers, Radar, Sun, Zap } from 'lucide-react';
import { Link, NavLink, Outlet, useLocation } from 'react-router';
import { BidBar } from './bid-bar';
import styles from './layout.module.css';
import { Logo } from './logo';
import { ServerStatus } from './server-status';

const pagesWithoutBid = new Set(['', 'today', 'tenders', 'results']);

export function Layout() {
  const [, section] = useLocation().pathname.split('/');

  const hasBid = section !== undefined && !pagesWithoutBid.has(section);

  return (
    <div className={styles.app} data-has-bid={hasBid}>
      <header className={styles.menu}>
        <Link className={styles.brand} to="/">
          <Logo />
          Tender Manager
        </Link>
        <nav aria-label="Main" className={styles.links}>
          <NavLink to="/today">
            <Sun aria-hidden size={17} />
            Today
          </NavLink>
          <Link
            aria-current={section === 'bid' || section === 'bids' ? 'page' : undefined}
            to="/bid"
          >
            <Layers aria-hidden size={17} />
            Bid room
          </Link>
          <NavLink to="/tenders">
            <Radar aria-hidden size={17} />
            New tenders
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
      {hasBid && <BidBar />}
      <main className={styles.main} key={section}>
        <Outlet />
      </main>
    </div>
  );
}
