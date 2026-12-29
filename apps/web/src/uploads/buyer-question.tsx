import type { Bid } from '@tender/contract';
import { formatDateTime } from '@tender/text';
import { MailCheck, MailQuestionMark } from 'lucide-react';
import { type SubmitEvent, useState } from 'react';
import { Link } from 'react-router';
import { useAskBuyer } from '../bid/use-bid';
import { Button } from '../ui/button';
import styles from './file-news.module.css';

type BuyerQuestionProps = { noticeId: string; question: NonNullable<Bid['buyerQuestion']> };

export function BuyerQuestion({ noticeId, question }: BuyerQuestionProps) {
  const { askedAt, lastDay } = question;
  const [text, setText] = useState(question.text);
  const askBuyer = useAskBuyer();
  const isOver = lastDay !== null && new Date(lastDay) < new Date();

  function handleSubmit(event: SubmitEvent) {
    event.preventDefault();
    askBuyer.mutate({ noticeId, text: text.trim() });
  }

  if (askedAt) {
    return (
      <section aria-labelledby="buyer-question" className={styles.news} data-is-read>
        <header className={styles.heading}>
          <MailCheck aria-hidden size={19} />
          <h2 id="buyer-question">You approved this question to the buyer</h2>
          <Link to="/bid/activity">See if it was sent</Link>
        </header>
        <p className={styles.note}>{question.text}</p>
        <p className={styles.quiet}>Approved on {formatDateTime(askedAt)}</p>
      </section>
    );
  }

  return (
    <section aria-labelledby="buyer-question" className={styles.news}>
      <header className={styles.heading}>
        <MailQuestionMark aria-hidden size={19} />
        <h2 id="buyer-question">The agent wrote a question to the buyer</h2>
      </header>
      <form className={styles.form} onSubmit={handleSubmit}>
        <p>
          {isOver
            ? 'The buyer does not take questions anymore.'
            : 'Nothing is sent before you approve it. In this demo it goes to our test inbox, not to the buyer.'}
          {lastDay && ` Last day for questions: ${formatDateTime(lastDay)}.`}
        </p>
        <label htmlFor="question-text">Question to the buyer</label>
        <textarea
          className={styles.input}
          id="question-text"
          maxLength={3000}
          onChange={({ currentTarget }) => {
            setText(currentTarget.value);
          }}
          readOnly={isOver}
          value={text}
        />
        {askBuyer.isError && (
          <p className={styles.error} role="alert">
            {askBuyer.error.message}
          </p>
        )}
        <Button disabled={isOver || text.trim() === '' || askBuyer.isPending} type="submit">
          {askBuyer.isPending ? 'Sending' : 'Approve and send'}
        </Button>
      </form>
    </section>
  );
}
