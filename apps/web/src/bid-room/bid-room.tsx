import { NotebookPen, RotateCcw } from 'lucide-react';
import { Fragment, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate, useSearchParams } from 'react-router';
import { isSafe, readBuyerChange } from '../bid/buyer-change';
import { isFirstDraftOpen } from '../bid/first-draft';
import { useBid, useReplay, useWriteFirstDraft } from '../bid/use-bid';
import { Button } from '../ui/button';
import { SplitPage } from '../ui/split-page';
import { AgentPanel } from './agent-panel';
import styles from './bid-room.module.css';
import type { BidRoomView } from './use-bid-room';
import { WatchNote } from './watch-note';

export function BidRoom() {
  const bid = useBid();
  const replay = useReplay();
  const writeFirstDraft = useWriteFirstDraft();
  const navigate = useNavigate();
  const [startCount, setStartCount] = useState(0);
  const [searchParams] = useSearchParams();
  const { search } = useLocation();

  const change = readBuyerChange(bid);
  const chosen = bid.promises.find(({ id }) => id === searchParams.get('promise'));
  const nextOpen = bid.promises.find((promise) => !isSafe(promise));
  const selected = chosen ?? nextOpen;
  const view: BidRoomView = { bid, change, selectedId: selected?.id };

  const problem = replay.error ?? writeFirstDraft.error;
  const isStarting = replay.isPending || writeFirstDraft.isPending;

  function startWith(start: typeof replay) {
    replay.reset();
    writeFirstDraft.reset();
    setStartCount(startCount + 1);
    void navigate('/bid');
    start.mutate();
  }

  return (
    <SplitPage
      action={
        <div className={styles.starts}>
          <Button
            disabled={isStarting || isFirstDraftOpen(bid)}
            onClick={() => {
              startWith(writeFirstDraft);
            }}
          >
            <NotebookPen aria-hidden size={15} />
            Write first draft
          </Button>
          <Button
            disabled={isStarting}
            onClick={() => {
              startWith(replay);
            }}
          >
            <RotateCcw aria-hidden size={15} />
            Replay change
          </Button>
        </div>
      }
      isSideOpen={chosen !== undefined}
      side={
        <AgentPanel
          bid={bid}
          change={change}
          chosenId={chosen?.id}
          key={startCount}
          nextOpen={nextOpen}
          promise={selected}
        />
      }
      title="Bid room"
    >
      {!isFirstDraftOpen(bid) && <WatchNote watch={bid.watch} />}
      {problem && (
        <p className={styles.error} role="alert">
          {problem.message}
        </p>
      )}
      <nav aria-label="Bid room" className={styles.tabs}>
        <NavLink end to={{ pathname: '/bid', search }}>
          {bid.firstDraft ? 'First draft' : 'Impact map'}
        </NavLink>
        <NavLink to={{ pathname: '/bid/promises', search }}>
          Promises <span className={styles.count}>{bid.promises.length}</span>
        </NavLink>
        <NavLink to={{ pathname: '/bid/activity', search }}>Activity</NavLink>
      </nav>
      <Fragment key={startCount}>
        <Outlet context={view} />
      </Fragment>
    </SplitPage>
  );
}
