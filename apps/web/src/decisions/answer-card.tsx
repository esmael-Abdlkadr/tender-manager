import type { MorningDecision } from '@tender/contract';
import { formatAgo, formatAnswer, formatDate, formatValue, shortenTitle } from '@tender/text';
import { MessageCircleQuestion } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { OwnWords } from '../answer/own-words';
import { sayNo, sayYes } from '../answer/plain-answer';
import { isUnderstood, useAnswerQuestion, useReadAnswer } from '../answer/use-asked-question';
import { Button } from '../ui/button';
import styles from './answer-card.module.css';
import { DecisionCard } from './decision-card';

type AnswerDecision = MorningDecision & { kind: 'answer' };
type AnswerCardProps = { decision: AnswerDecision };

export function AnswerCard({ decision }: AnswerCardProps) {
  const { followUp, lastAnswer, question, tender } = decision;
  const { askedAt, helper, id, title, value } = question;
  const [hasOwnWords, setHasOwnWords] = useState(false);
  const answer = useAnswerQuestion(id);
  const read = useReadAnswer(id);

  return (
    <DecisionCard
      actions={
        isUnderstood(read) ? null : (
          <>
            <Button
              disabled={answer.isPending}
              kind="main"
              onClick={() => {
                answer.mutate(sayYes);
              }}
            >
              They said yes
            </Button>
            <Button
              disabled={answer.isPending}
              onClick={() => {
                answer.mutate(sayNo);
              }}
            >
              They said no
            </Button>
            <Button
              aria-expanded={hasOwnWords}
              onClick={() => {
                setHasOwnWords(!hasOwnWords);
              }}
            >
              Something else
            </Button>
          </>
        )
      }
      error={answer.error}
      Icon={MessageCircleQuestion}
      question={`What did the ${helper} say?`}
      tender={shortenTitle(tender)}
      tone="open"
    >
      <div className={styles.story}>
        {lastAnswer && <p>{formatAnswer(lastAnswer)} So I went on.</p>}
        <p>
          I asked the {helper} {formatAgo(askedAt, new Date())}: {title},{' '}
          <strong>{formatValue(value)}</strong>. They answer on{' '}
          <Link to={`/answer/${id}`}>this page</Link>, and you can also tell me here.
        </p>
        <p className={styles.next}>{describeFollowUp(followUp)}</p>
      </div>
      {hasOwnWords && (
        <OwnWords answer={answer} label={`What did the ${helper} say?`} read={read} />
      )}
    </DecisionCard>
  );
}

function describeFollowUp({ at, kind }: AnswerDecision['followUp']): string {
  return kind === 'askAgain'
    ? `No answer until ${formatDate(at)}? Then I ask them again.`
    : `No answer until ${formatDate(at)}? Then I look for another way.`;
}
