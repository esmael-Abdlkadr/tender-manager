import { formatAgo, formatCount } from '@tender/text';
import { useSearchParams } from 'react-router';
import { SplitPage } from '../ui/split-page';
import { GoalForm } from './goal-form';
import { TenderList } from './tender-list';
import { TenderPanel } from './tender-panel';
import styles from './tenders-page.module.css';
import { useScout } from './use-scout';

export function TendersPage() {
  const { scout, error } = useScout();
  const [searchParams] = useSearchParams();
  const chosen = scout?.tenders.find(({ id }) => id === searchParams.get('tender'));
  const selected = chosen ?? scout?.tenders[0];

  return (
    <SplitPage
      isSideOpen={chosen !== undefined}
      side={<TenderPanel isChosen={chosen !== undefined} tender={selected} />}
      title="New tenders"
    >
      <section className={styles.tenders}>
        <p className={styles.quiet}>
          {scout?.lastRun
            ? `The agent looked ${formatAgo(scout.lastRun.at, new Date())} and read ${formatCount(scout.lastRun.readNotices, 'new notice')}.`
            : 'The agent looks at Find a Tender every 30 minutes.'}
        </p>
        {scout && <GoalForm goal={scout.goal} key={JSON.stringify(scout.goal)} />}
        {scout && (
          <TenderList
            otherTenders={scout.otherTenders}
            selectedId={selected?.id}
            tenders={scout.tenders}
          />
        )}
        {!scout && !error && <p className={styles.quiet}>Loading the tenders.</p>}
        {error && (
          <p className={styles.error} role="alert">
            The tenders cannot be shown. {error.message}
          </p>
        )}
      </section>
    </SplitPage>
  );
}
