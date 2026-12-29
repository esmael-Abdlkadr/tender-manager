import type { AskedQuestion } from '@tender/contract';
import { formatValue } from '@tender/text';
import { ArrowRight } from 'lucide-react';
import { useParams } from 'react-router';
import { Button } from '../ui/button';
import { Verdict } from '../ui/verdict';
import styles from './answer-page.module.css';
import { useAnswerQuestion, useAskedQuestion } from './use-asked-question';

export function AnswerPage() {
  const { questionId = '' } = useParams();
  const { data: question, error } = useAskedQuestion(questionId);

  return (
    <main className={styles.page}>
      <article className={styles.card}>
        {question ? (
          <Question question={question} questionId={questionId} />
        ) : (
          <Verdict title={error ? 'This question cannot be shown' : 'Loading'} tone="open">
            {error ? error.message : 'One moment, please.'}
          </Verdict>
        )}
      </article>
    </main>
  );
}

type QuestionProps = { question: AskedQuestion; questionId: string };

function Question({ question, questionId }: QuestionProps) {
  const { before, isAgreed, isOpen, tender, title, value } = question;
  const answer = useAnswerQuestion(questionId);

  if (!isOpen) {
    return (
      <Verdict title="Thank you" tone={isAgreed ? 'good' : 'open'}>
        {describeAnswer(isAgreed)}
      </Verdict>
    );
  }
  return (
    <>
      <Verdict title="Is this possible?" tone="open">
        Our bid for “{tender}” only works with this change.
      </Verdict>
      <div className={styles.question}>
        <h3>{title}</h3>
        <p className={styles.change}>
          {before && (
            <>
              <span>{formatValue(before)}</span>
              <ArrowRight aria-label="to" size={18} />
            </>
          )}
          <strong>{formatValue(value)}</strong>
        </p>
        {answer.isError && (
          <p className={styles.error} role="alert">
            {answer.error.message}
          </p>
        )}
        <div className={styles.actions}>
          <Button
            disabled={answer.isPending}
            kind="main"
            onClick={() => {
              answer.mutate({ isAgreed: true });
            }}
          >
            Yes, it is possible
          </Button>
          <Button
            disabled={answer.isPending}
            onClick={() => {
              answer.mutate({ isAgreed: false });
            }}
          >
            No
          </Button>
        </div>
      </div>
    </>
  );
}

function describeAnswer(isAgreed: boolean | null): string {
  switch (isAgreed) {
    case true:
      return 'You said yes. The agent checked every promise again and continues with the bid.';
    case false:
      return 'You said no. The agent looks for another way now.';
    case null:
      return 'This bid is stopped. We do not need an answer anymore.';
  }
}
