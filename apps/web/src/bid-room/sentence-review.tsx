import type { BidPromise, Job } from '@tender/contract';
import { isUpToDate, promiseStatus, reword, type Wording } from '@tender/engine';
import { formatReason, restorePlaces, toPlainText } from '@tender/text';
import { Pencil } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import type { BidSources } from '../bid/bid-sources';
import { SentenceText } from '../bid/sentence-text';
import { readHeading } from '../bid/first-draft';
import { isOpenJob } from '../bid/open-job';
import { failureMessages, useAskAgent } from '../bid/use-agent';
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
  round: number;
  sources: BidSources;
};

function runsAnotherWay({ checks }: Wording): boolean {
  return checks.some((check) => check.kind === 'comparison' && check.isExcused);
}

function placesOf({ sourceVersions }: Wording): string {
  return Object.keys(sourceVersions)
    .map((sourceId) => `{${sourceId}}`)
    .join(' ');
}

export function SentenceReview({ job, now, promise, round, sources }: SentenceReviewProps) {
  const suggested = promise.draft ?? promise.wording;
  const isBlank = suggested.sentence === '';
  const [editedText, setEditedText] = useState<string | null>(isBlank ? '' : null);
  const approve = useApprove();
  const askAgent = useAskAgent();

  const sentence =
    editedText === null
      ? suggested.sentence
      : restorePlaces(
          editedText.trim(),
          isBlank ? placesOf(suggested) : suggested.sentence,
          sources,
        );
  const wording = reword(suggested, sentence, sources, now);
  const status = promiseStatus({ wording, isApproved: true }, sources, now);
  const hasLostExcuse =
    status.kind === 'broken' && runsAnotherWay(suggested) && !runsAnotherWay(wording);
  const explanation =
    promise.draft && isUpToDate(promise.draft, sources)
      ? promise.draft.meaning
      : promise.status.reasons
          .filter(({ kind }) => kind === 'sourceChanged')
          .map((reason) => formatReason(reason, sources))
          .join(' ');
  const reasons = new Set(status.reasons.map((reason) => formatReason(reason, sources)));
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
    askAgent.reset();
    approve.mutate({ round, promise, sentence, sourceVersions: wording.sourceVersions });
  }

  function handleAskAgent() {
    approve.reset();
    askAgent.mutate(promise.id);
  }

  return (
    <section className={styles.details}>
      <header>
        <h2>{toPlainText(readHeading(promise), sources)}</h2>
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
          autoFocus={!isBlank}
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
            {[...reasons].map((reason) => (
              <li key={reason}>{reason}</li>
            ))}
            {hasLostExcuse && <li>Another way is allowed only with the suggested words.</li>}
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
          {(isBlank || editedText === null) && (
            <Button disabled={isBusy} onClick={handleAskAgent}>
              {isWriting ? 'Writing' : isBlank ? 'Let the agent write it' : 'Write a new one'}
            </Button>
          )}
          {!isBlank && (
            <Button
              disabled={isBusy}
              onClick={() => {
                setEditedText(editedText === null ? plainText : null);
              }}
            >
              {editedText === null && <Pencil aria-hidden size={14} />}
              {editedText === null ? 'Edit' : 'Cancel'}
            </Button>
          )}
        </div>
      </div>
    </section>
  );
}
