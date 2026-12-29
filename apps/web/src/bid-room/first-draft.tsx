import type { Bid, BidPromise, JobFailure } from '@tender/contract';
import { formatDay } from '@tender/text';
import { ChevronRight, NotebookPen } from 'lucide-react';
import { Link } from 'react-router';
import { type BidSources, readSources } from '../bid/bid-sources';
import { isFirstDraftOpen, readAnswerStatus } from '../bid/first-draft';
import { isOpenJob } from '../bid/open-job';
import { SentenceText } from '../bid/sentence-text';
import { useWriteFirstDraft } from '../bid/use-bid';
import { Button } from '../ui/button';
import { StatusLabel } from '../ui/status-label';
import styles from './first-draft.module.css';
import { PromiseIcon } from './promise-icon';

const failures: Record<JobFailure, string> = {
  busy: 'Gemini is busy, or its free calls for today are used up. Try again later, or write the answers yourself.',
  limitReached: 'The agent reached its limit for today. You can write the answers yourself.',
  noAnswer: 'The agent did not find good answers. Try again, or write them yourself.',
  notConnected: 'The agent is not connected here. You can write the answers yourself.',
  tooLate: 'Something changed while the agent was writing. Try again.',
};

type FirstDraftProps = { bid: Bid; selectedId: string | undefined };

export function FirstDraft({ bid, selectedId }: FirstDraftProps) {
  const writeAgain = useWriteFirstDraft();
  const { firstDraft, notice, promises } = bid;
  const sources = readSources(bid);
  const day = formatDay(notice.publishedAt);
  const isWriting = isOpenJob(firstDraft);
  const failure = isFirstDraftOpen(bid) ? firstDraft?.failure : null;
  const problem = writeAgain.error?.message ?? (failure && failures[failure]);

  return (
    <section aria-labelledby="first-draft" className={styles.section}>
      <header className={styles.heading}>
        <NotebookPen aria-hidden size={19} />
        <h2 id="first-draft">First draft</h2>
        <a href={notice.url} rel="noreferrer" target="_blank">
          {day}
        </a>
      </header>
      <p className={styles.note}>{describeQuestions(bid, day)}</p>
      {problem && !isWriting && (
        <div className={styles.problem}>
          <p role="alert">{problem}</p>
          <Button
            disabled={writeAgain.isPending}
            onClick={() => {
              writeAgain.mutate();
            }}
          >
            Try again
          </Button>
        </div>
      )}
      <ol className={styles.answers}>
        {promises.map((promise) => (
          <li key={promise.id}>
            <Link
              aria-current={promise.id === selectedId}
              preventScrollReset
              to={`?promise=${promise.id}`}
            >
              <PromiseIcon promiseId={promise.id} />
              <Answer isWriting={isWriting} promise={promise} sources={sources} />
              <ChevronRight aria-hidden className={styles.arrow} size={16} />
            </Link>
          </li>
        ))}
      </ol>
      <p className={styles.note}>
        The tender and the buyer’s notices are real. The company facts are test data.
      </p>
    </section>
  );
}

function describeQuestions(bid: Bid, day: string): string {
  if (!bid.isExample) {
    return 'The agent made these questions from the notice. Code wrote the price and the dates. Read the other answers before you approve them.';
  }
  const examples =
    'The real notice shows only the titles of the questions, so we wrote example questions.';
  return isFirstDraftOpen(bid)
    ? `The demo is back on ${day}. The buyer’s change comes after you approve every answer. ${examples}`
    : examples;
}

type AnswerProps = { isWriting: boolean; promise: BidPromise; sources: BidSources };

function Answer({ isWriting, promise, sources }: AnswerProps) {
  const { draft, question, title, wording } = promise;
  const { sentence } = draft ?? wording;

  return (
    <>
      <span className={styles.answer}>
        <strong>{question ?? title}</strong>
        {isWriting && sentence === '' ? (
          <span aria-label="The agent is writing" className={styles.writing} role="img" />
        ) : (
          <span className={styles.sentence}>
            <SentenceText sentence={sentence} sources={sources} />
          </span>
        )}
      </span>
      {!isWriting && <StatusLabel kind={readAnswerStatus(promise)} />}
    </>
  );
}
