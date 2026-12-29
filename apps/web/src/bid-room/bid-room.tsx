import { RotateCcw } from 'lucide-react';
import { Fragment, useState } from 'react';
import { NavLink, Outlet, useLocation, useSearchParams } from 'react-router';
import { isSafe, readBuyerChange } from '../bid/buyer-change';
import { useBid, useReplay } from '../bid/use-bid';
import { Button } from '../ui/button';
import { AgentPanel } from './agent-panel';
import styles from './bid-room.module.css';
import type { BidRoomView } from './use-bid-room';
import { WatchNote } from './watch-note';

export function BidRoom() {
  const bid = useBid();
  const replay = useReplay();
  const [replayCount, setReplayCount] = useState(0);
  const [searchParams, setSearchParams] = useSearchParams();
  const { search } = useLocation();

  const change = readBuyerChange(bid);
  const chosen = bid.promises.find(({ id }) => id === searchParams.get('promise'));
  const nextOpen = bid.promises.find((promise) => !isSafe(promise));
  const selected = chosen ?? nextOpen;
  const view: BidRoomView = { bid, change, selectedId: selected?.id };

  function handleReplay() {
    setSearchParams({});
    setReplayCount(replayCount + 1);
    replay.mutate();
  }

  return (
    <div className={styles.room} data-has-choice={chosen !== undefined}>
      <div className={styles.work}>
        <header className={styles.heading}>
          <h1>Bid room</h1>
          <Button disabled={replay.isPending} onClick={handleReplay}>
            <RotateCcw aria-hidden size={15} />
            Replay change
          </Button>
        </header>
        <WatchNote watch={bid.watch} />
        {replay.isError && (
          <p className={styles.error} role="alert">
            {replay.error.message}
          </p>
        )}
        <nav aria-label="Bid room" className={styles.tabs}>
          <NavLink end to={{ pathname: '/bid', search }}>
            Impact map
          </NavLink>
          <NavLink to={{ pathname: '/bid/promises', search }}>
            Promises <span className={styles.count}>{bid.promises.length}</span>
          </NavLink>
          <NavLink to={{ pathname: '/bid/activity', search }}>Activity</NavLink>
        </nav>
        <Fragment key={replayCount}>
          <Outlet context={view} />
        </Fragment>
      </div>
      <AgentPanel
        bid={bid}
        change={change}
        chosenId={chosen?.id}
        key={replayCount}
        nextOpen={nextOpen}
        promise={selected}
      />
    </div>
  );
}
