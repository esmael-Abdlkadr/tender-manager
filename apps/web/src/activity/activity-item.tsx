import type { ActivityEntry } from '@tender/contract';
import { formatAgo, formatCount, formatDateTime } from '@tender/text';
import {
  Check,
  FilePlus2,
  FileText,
  type LucideIcon,
  Mail,
  Megaphone,
  NotebookPen,
  PenLine,
  SlidersHorizontal,
} from 'lucide-react';
import type { ReactNode } from 'react';
import styles from './activity-item.module.css';
import { EmailDetails } from './email-details';

const icons: Record<ActivityEntry['kind'], LucideIcon> = {
  approval: Check,
  email: Mail,
  fact: SlidersHorizontal,
  file: FileText,
  firstDraft: NotebookPen,
  notice: Megaphone,
  rules: FilePlus2,
  sentence: PenLine,
};

export function ActivityItem({ entry }: { entry: ActivityEntry }) {
  const Icon = icons[entry.kind];

  return (
    <li className={styles.item} data-kind={entry.kind}>
      <span className={styles.icon}>
        <Icon aria-hidden size={15} />
      </span>
      <div className={styles.content}>
        <header className={styles.heading}>
          <h3>{readTitle(entry)}</h3>
          <time dateTime={entry.at} title={`${formatDateTime(entry.at)} in London`}>
            {formatAgo(entry.at, new Date())}
          </time>
        </header>
        {readDetails(entry)}
      </div>
    </li>
  );
}

function readTitle(entry: ActivityEntry): string {
  switch (entry.kind) {
    case 'approval':
      return `You approved: ${entry.promise}`;
    case 'email':
      return entry.recipient === 'buyer'
        ? 'You approved a question to the buyer'
        : 'The agent wrote an email to the team';
    case 'fact':
      return `You changed a fact: ${entry.title}`;
    case 'file':
      return 'You read the new buyer file';
    case 'firstDraft':
      return entry.isWritten
        ? 'The agent wrote the first draft'
        : 'The agent could not write the first draft';
    case 'notice':
      return 'The buyer published this notice';
    case 'rules':
      return `You used ${formatCount(entry.titles.length, 'rule')} from ${entry.fileName}`;
    case 'sentence':
      return entry.isWritten
        ? `The agent wrote a new sentence: ${entry.promise}`
        : `The agent could not write a sentence: ${entry.promise}`;
  }
}

function readDetails(entry: ActivityEntry): ReactNode {
  switch (entry.kind) {
    case 'approval':
      return <blockquote>{entry.sentence}</blockquote>;
    case 'email':
      return <EmailDetails email={entry} />;
    case 'fact':
      return (
        <p>
          {entry.before} → <strong>{entry.after}</strong>
        </p>
      );
    case 'file':
      return <p className={styles.note}>{entry.note}</p>;
    case 'notice':
      return (
        <p>
          {entry.changedRules.length > 0 && `Changed rules: ${entry.changedRules.join(', ')}. `}
          <a href={entry.url} rel="noreferrer" target="_blank">
            Open the notice
          </a>
        </p>
      );
    case 'rules':
      return <p className={styles.note}>{entry.titles.join(', ')}</p>;
    case 'firstDraft':
    case 'sentence':
      return null;
  }
}
