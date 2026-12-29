import type { BidDate } from '@tender/contract';
import { formatDateKind, formatDay, formatTimeLeft, shortenTitle } from '@tender/text';
import { CalendarCheck, CalendarPlus } from 'lucide-react';
import { ButtonLink } from '../ui/button-link';
import styles from './date-list.module.css';

type DateListProps = { dates: readonly BidDate[]; hasCalendar: boolean };

export function DateList({ dates, hasCalendar }: DateListProps) {
  if (dates.length === 0) {
    return null;
  }
  return (
    <section aria-labelledby="dates" className={styles.dates}>
      <header>
        <h2 id="dates">Next dates</h2>
        {hasCalendar ? (
          <span className={styles.saved}>
            <CalendarCheck aria-hidden size={16} />
            The agent keeps them in your Google Calendar
          </span>
        ) : (
          <ButtonLink download href="/api/dates/file">
            <CalendarPlus aria-hidden size={16} />
            Add to my calendar
          </ButtonLink>
        )}
      </header>
      <ol>
        {dates.map(({ at, id, kind, tender }) => (
          <li data-kind={kind} key={id}>
            <time dateTime={at}>{formatDay(at)}</time>
            <strong>{formatDateKind(kind)}</strong>
            <span className={styles.tender}>{shortenTitle(tender)}</span>
            <small>{formatTimeLeft(at, new Date())}</small>
          </li>
        ))}
      </ol>
    </section>
  );
}
