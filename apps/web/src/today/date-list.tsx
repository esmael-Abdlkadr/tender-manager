import type { BidDate, MorningDecision } from '@tender/contract';
import { formatDateKind, formatDay, formatTimeLeft, shortenTitle } from '@tender/text';
import { CalendarCheck, CalendarPlus } from 'lucide-react';
import { ButtonLink } from '../ui/button-link';
import styles from './date-list.module.css';

type DateListProps = {
  dates: readonly BidDate[];
  decisions: readonly MorningDecision[];
  hasCalendar: boolean;
};

type NextDate = { id: string; at: string; words: string; tender: string; kind: string };

export function DateList({ dates, decisions, hasCalendar }: DateListProps) {
  const shown = [...dates.map(toNextDate), ...decisions.flatMap(toNextStep)].toSorted(
    (left, right) => Date.parse(left.at) - Date.parse(right.at),
  );
  if (shown.length === 0) {
    return null;
  }
  return (
    <section aria-labelledby="dates" className={styles.dates}>
      <header>
        <h2 id="dates">Next dates</h2>
        {hasCalendar ? (
          <span className={styles.saved}>
            <CalendarCheck aria-hidden size={16} />
            The dates of the buyers are in your Google Calendar
          </span>
        ) : (
          <ButtonLink download href="/api/dates/file">
            <CalendarPlus aria-hidden size={16} />
            Add to my calendar
          </ButtonLink>
        )}
      </header>
      <ol>
        {shown.map(({ at, id, kind, tender, words }) => (
          <li data-kind={kind} key={id}>
            <time dateTime={at}>{formatDay(at)}</time>
            <strong>{words}</strong>
            <span className={styles.tender}>{shortenTitle(tender)}</span>
            <small>{formatTimeLeft(at, new Date())}</small>
          </li>
        ))}
      </ol>
    </section>
  );
}

function toNextDate({ at, id, kind, tender }: BidDate): NextDate {
  return { id, at, kind, tender, words: formatDateKind(kind) };
}

function toNextStep(decision: MorningDecision): NextDate[] {
  if (decision.kind !== 'answer') {
    return [];
  }
  const { followUp, question, tender } = decision;
  const who = question.helper === 'team' ? 'our team' : 'the buyer';
  const words =
    followUp.kind === 'askAgain'
      ? `I ask ${who} again, if there is no answer`
      : `I stop waiting for ${who} and look for another way`;
  return [{ id: question.id, at: followUp.at, kind: 'agent', tender, words }];
}
