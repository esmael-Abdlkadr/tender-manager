import type { MorningDecision } from '@tender/contract';
import { formatAgo, formatValue, shortenTitle } from '@tender/text';
import { MessageCircleQuestion } from 'lucide-react';
import { Button } from '../ui/button';
import { DecisionCard } from './decision-card';
import { useDecide } from './use-decide';

type AnswerCardProps = { decision: MorningDecision & { kind: 'answer' } };

export function AnswerCard({ decision }: AnswerCardProps) {
  const { bidId, question, tender } = decision;
  const { askedAt, helper, id, title, value } = question;
  const decide = useDecide();

  function answer(isAgreed: boolean) {
    decide.mutate({ bidId, path: `questions/${id}/answer`, body: { isAgreed } });
  }

  return (
    <DecisionCard
      actions={
        <>
          <Button
            disabled={decide.isPending}
            kind="main"
            onClick={() => {
              answer(true);
            }}
          >
            They said yes
          </Button>
          <Button
            disabled={decide.isPending}
            onClick={() => {
              answer(false);
            }}
          >
            They said no
          </Button>
        </>
      }
      error={decide.error}
      Icon={MessageCircleQuestion}
      question={`What did the ${helper} say?`}
      tender={shortenTitle(tender)}
      tone="open"
    >
      <p>
        I asked {formatAgo(askedAt, new Date())}: {title}, <strong>{formatValue(value)}</strong>. My
        question is not a proof. The bid changes only when they say yes. They can click yes in my
        email, or you can tell me here.
      </p>
    </DecisionCard>
  );
}
