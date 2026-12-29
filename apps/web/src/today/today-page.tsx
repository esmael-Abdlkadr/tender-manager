import { isQuestion, type Morning, type MorningDecision } from '@tender/contract';
import { describeNeeds, formatCount } from '@tender/text';
import { DecisionList } from '../decisions/decision-list';
import { useMorning } from '../decisions/use-morning';
import { WatchedContracts } from '../ending-contracts/watched-contracts';
import { LastAnswer } from '../orders/last-answer';
import { OrderBox } from '../orders/order-box';
import { useVisit } from '../visitor/use-visit';
import { AgentShift } from './agent-shift';
import { BidList } from './bid-list';
import { DateList } from './date-list';
import styles from './today-page.module.css';

export function TodayPage() {
  const { data: visit } = useVisit();
  const { morning, error } = useMorning();
  const decisions = morning?.decisions ?? [];
  const yeses = decisions.filter((decision) => !isQuestion(decision));
  const questions = decisions.filter(isQuestion);

  return (
    <div className={styles.page}>
      <div className={styles.work}>
        <header>
          <h1>{describeTitle(morning, yeses, questions)}</h1>
          <p className={styles.quiet}>{morning ? describeWork(morning) : 'Loading your bids.'}</p>
        </header>
        {error && (
          <p className={styles.error} role="alert">
            Your bids cannot be shown. {error.message}
          </p>
        )}
        <OrderBox morning={morning} />
        {morning && (
          <>
            {morning.shift?.order && !hasPlan(decisions) && <LastAnswer shift={morning.shift} />}
            {yeses.length > 0 && <DecisionList decisions={yeses} exampleId={visit?.bidId} />}
            {questions.length > 0 && (
              <section className={styles.questions}>
                {yeses.length > 0 && <h2>{describeQuestions(questions.length)}</h2>}
                <DecisionList decisions={questions} exampleId={visit?.bidId} />
              </section>
            )}
            <BidList bids={morning.bids} />
            <WatchedContracts contracts={morning.watchedContracts} />
            <DateList
              dates={morning.dates}
              decisions={decisions}
              hasCalendar={morning.hasCalendar}
            />
            <p className={styles.quiet}>
              The tenders and the buyers’ notices are real. The company facts are test data.
            </p>
          </>
        )}
      </div>
      <AgentShift morning={morning} />
    </div>
  );
}

function describeTitle(
  morning: Morning | undefined,
  decisions: readonly MorningDecision[],
  questions: readonly MorningDecision[],
): string {
  if (!morning) {
    return 'Today';
  }
  return morning.shift?.state === 'working' && decisions.length === 0
    ? 'Your agent is working'
    : describeNeeds({ decisions, questions });
}

function hasPlan(decisions: readonly MorningDecision[]): boolean {
  return decisions.some(({ kind }) => kind === 'plan');
}

function describeQuestions(count: number): string {
  return count === 1 ? 'One question for you' : `${count} questions for you`;
}

function describeWork({ decisions, shift }: Morning): string {
  if (!shift) {
    return 'Let the agent work one time. It finds tenders, writes the bids, attacks them like the buyer, and repairs them.';
  }
  if (shift.order) {
    if (shift.state === 'working') {
      return 'It works on your order now.';
    }
    return hasPlan(decisions)
      ? 'It changes nothing before your yes.'
      : 'A buyer gets an email only after your yes.';
  }
  const count = formatCount(shift.steps.length, 'thing');
  return shift.state === 'working'
    ? `It did ${count} until now. Then you see what needs your yes.`
    : `The agent did ${count} by itself. Nothing went to a buyer.`;
}
