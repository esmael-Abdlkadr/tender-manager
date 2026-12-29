import type { BidPromise, Job } from '@tender/contract';
import { promiseStatus, withCurrentVersions } from '@tender/engine';
import { Pencil } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import type { BidSources } from '../bid/bid-sources';
import { formatReason } from '../bid/format-value';
import { restorePlaces, toPlainText } from '../bid/sentence';
import { SentenceText } from '../bid/sentence-text';
import { failureMessages, isOpenJob, useAskAgent } from '../bid/use-agent';
import { useApprove } from '../bid/use-bid';
import { Button } from '../ui/button';
import { CopyButton } from '../ui/copy-button';
import { Evidence } from './evidence';
import { SentenceWriter } from './sentence-writer';
import styles from './promise-details.module.css';

type SentenceReviewProps = {
  job: Job | null;
  now: Date;
  promise: BidPromise;
  sources: BidSources;
};

export function SentenceReview({ job, now, promise, sources }: SentenceReviewProps) {
  const [editedText, setEditedText] = useState<string | null>(null);
  const approve = useApprove();
  const askAgent = useAskAgent();

  const suggested = promise.draft ?? promise.wording;
  const sentence =
    editedText === null
      ? suggested.sentence
      : restorePlaces(editedText.trim(), suggested.sentence, sources);
  const wording = withCurrentVersions({ ...suggested, sentence }, sources);
  const status = promiseStatus({ wording, isApproved: true }, sources, now);
  const explanation =
    promise.draft?.meaning ??
    promise.status.reasons
      .filter(({ kind }) => kind === 'sourceChanged')
      .map((reason) => formatReason(reason, sources))
      .join(' ');
  const plainText = toPlainText(sentence, sources);
  const isWriting = askAgent.isPending || isOpenJob(job);
  const isBusy = isWriting || approve.isPending;
  const canApprove = status.kind === 'safe' && sentence !== '';
  const unproven = (promise.draft?.unproven ?? []).filter(
    (words) => editedText === null || plainText.includes(words),
  );
  const problem =
    approve.error?.message ??
    askAgent.error?.message ??
    (job?.failure ? failureMessages[job.failure] : null);

  function handleApprove() {
    approve.mutate({ promise, sentence, sourceVersions: wording.sourceVersions });
  }

  return (
    <section className={styles.details}>
      <header>
        <h2>{toPlainText(promise.title, sources)}</h2>
        {explanation && <p className={styles.meaning}>{explanation}</p>}
      </header>

      <div className={styles.sentenceHeading}>
        <h3 id="sentence">{promise.draft ? 'Suggested sentence' : 'Your sentence'}</h3>
        <CopyButton label="Copy the sentence" text={plainText} />
      </div>
      {editedText === null ? (
        <blockquote className={styles.sentence}>
          <SentenceText sentence={sentence} sources={sources} />
        </blockquote>
      ) : (
        <textarea
          aria-labelledby="sentence"
          autoFocus
          className={styles.editor}
          maxLength={2000}
          onChange={({ currentTarget }) => {
            setEditedText(currentTarget.value);
          }}
          value={editedText}
        />
      )}

      {promise.draft && editedText === null && <SentenceWriter draft={promise.draft} />}

      <div className={styles.decision}>
        <Evidence now={now} sources={sources} wording={wording} />

        {status.kind !== 'safe' && (
          <ul className={styles.problems} role="status">
            {status.reasons.map((reason) => (
              <li key={JSON.stringify(reason)}>{formatReason(reason, sources)}</li>
            ))}
            <li>
              <Link to="/facts">Open company facts</Link>
            </li>
          </ul>
        )}
        {unproven.length > 0 && (
          <ul className={styles.problems}>
            {unproven.map((words) => (
              <li key={words}>No company fact proves this: “{words}”. Check it yourself.</li>
            ))}
          </ul>
        )}
        {problem && !isWriting && (
          <p className={styles.error} role="alert">
            {problem}
          </p>
        )}

        <div className={styles.actions}>
          <Button disabled={!canApprove || isBusy} kind="main" onClick={handleApprove}>
            {approve.isPending ? 'Saving' : 'Approve'}
          </Button>
          {editedText === null && (
            <Button
              disabled={isBusy}
              onClick={() => {
                askAgent.mutate(promise.id);
              }}
            >
              {isWriting ? 'Writing' : 'Write a new one'}
            </Button>
          )}
          <Button
            disabled={isBusy}
            onClick={() => {
              setEditedText(editedText === null ? plainText : null);
            }}
          >
            {editedText === null && <Pencil aria-hidden size={14} />}
            {editedText === null ? 'Edit' : 'Cancel'}
          </Button>
        </div>
      </div>
    </section>
  );
}
