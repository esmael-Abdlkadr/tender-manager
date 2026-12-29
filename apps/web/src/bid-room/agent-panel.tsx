import type { Bid, BidPromise, Job } from '@tender/contract';
import { toPlainText } from '@tender/text';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { Link } from 'react-router';
import { readSources } from '../bid/bid-sources';
import { type BuyerChange, isSafe } from '../bid/buyer-change';
import { isFirstDraftOpen, readHeading } from '../bid/first-draft';
import { isOpenJob } from '../bid/open-job';
import { useJob } from '../bid/use-agent';
import glassRing from '../ui/glass-ring.webp';
import styles from './agent-panel.module.css';
import { type AgentStep, AgentSteps } from './agent-steps';
import { Objections } from './objections';
import { readFirstDraftSteps, readReviewSteps, readWritingSteps } from './read-steps';
import { SafePromise } from './safe-promise';
import { SentenceReview } from './sentence-review';

type AgentPanelProps = {
  bid: Bid;
  change: BuyerChange;
  chosenId: string | undefined;
  nextOpen: BidPromise | undefined;
  promise: BidPromise | undefined;
};

export function AgentPanel({ bid, change, chosenId, nextOpen, promise }: AgentPanelProps) {
  const sources = readSources(bid);
  const panel = useRef<HTMLElement>(null);
  const job = useJob(promise);
  const isDrafting = isOpenJob(bid.firstDraft);
  const isWriting = isDrafting || isOpenJob(job);
  const now = new Date(bid.notice.publishedAt);

  useEffect(() => {
    if (chosenId) {
      panel.current?.scrollIntoView({ block: 'start' });
    }
  }, [chosenId]);

  return (
    <aside aria-label="Bid agent" className={styles.panel} data-is-writing={isWriting} ref={panel}>
      <Link className={styles.back} to={{ search: '' }}>
        <ArrowLeft aria-hidden size={16} />
        All promises
      </Link>
      <header className={styles.agent}>
        <img alt="" className={styles.picture} height={720} src={glassRing} width={960} />
        <h2>Bid agent</h2>
        <p role="status">{describeWork(bid, job)}</p>
      </header>
      <AgentSteps key={isWriting ? 'writing' : 'review'} steps={readSteps(bid, change, job)} />

      {!isDrafting && (
        <div className={styles.answer}>
          {!promise && (
            <section>
              <h2>Every promise is safe</h2>
              <NextStep readiness={bid.readiness} />
            </section>
          )}
          {promise && <Objections objections={bid.objections} promiseId={promise.id} />}
          {promise && !isSafe(promise) && (
            <SentenceReview
              job={job}
              key={`${promise.id}-${promise.approvalVersion}-${promise.draft?.answeredAt ?? ''}`}
              now={now}
              promise={promise}
              round={bid.round}
              sources={sources}
            />
          )}
          {promise && isSafe(promise) && (
            <>
              <SafePromise now={now} promise={promise} sources={sources} />
              {nextOpen ? (
                <Link className={styles.next} preventScrollReset to={`?promise=${nextOpen.id}`}>
                  Next: {toPlainText(readHeading(nextOpen), sources)}
                  <ArrowRight aria-hidden size={15} />
                </Link>
              ) : (
                <section>
                  <NextStep readiness={bid.readiness} />
                </section>
              )}
            </>
          )}
        </div>
      )}
    </aside>
  );
}

function describeWork(bid: Bid, job: Job | null): string {
  if (isOpenJob(job)) {
    return 'Writing a new sentence';
  }
  if (!isFirstDraftOpen(bid)) {
    return 'Review complete';
  }
  if (bid.firstDraft?.state === 'failed') {
    return 'The first draft is not written';
  }
  return isOpenJob(bid.firstDraft) ? 'Writing the first draft' : 'First draft complete';
}

function readSteps(bid: Bid, change: BuyerChange, job: Job | null): AgentStep[] {
  if (isOpenJob(job)) {
    return readWritingSteps(job);
  }
  return bid.firstDraft
    ? readFirstDraftSteps(bid.firstDraft.state, bid.readiness)
    : readReviewSteps(bid, change);
}

function NextStep({ readiness }: Pick<Bid, 'readiness'>) {
  if (readiness.isReady) {
    return <p>Nothing waits for you. The bid is ready to send.</p>;
  }
  if (readiness.hasUnreadFile) {
    return (
      <>
        <p>The buyer also changed a file. Add it, and the agent finds what is different.</p>
        <Link className={styles.next} to="/documents">
          Open buyer documents
          <ArrowRight aria-hidden size={15} />
        </Link>
      </>
    );
  }
  return (
    <p>
      {readiness.hasNewerNotice
        ? 'The buyer published a new notice.'
        : 'Some of the buyer’s rules have no answer yet. Answer them on the impact map.'}
    </p>
  );
}
