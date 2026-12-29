import type { Bid } from '@tender/contract';
import { formatDateTime } from '@tender/text';
import { CircleAlert, CircleCheck } from 'lucide-react';
import { type SubmitEvent, useState } from 'react';
import { useCheckFile } from '../bid/use-bid';
import { Button } from '../ui/button';
import styles from './file-news.module.css';

type FileNewsProps = { news: NonNullable<Bid['fileNews']>; notice: Bid['notice'] };

export function FileNews({ news, notice }: FileNewsProps) {
  const [note, setNote] = useState('');
  const checkFile = useCheckFile();
  const { check, quotes } = news;

  function handleSubmit(event: SubmitEvent) {
    event.preventDefault();
    checkFile.mutate({ noticeId: notice.id, note: note.trim() });
  }

  return (
    <section aria-labelledby="file-news" className={styles.news} data-is-read={check !== null}>
      <header className={styles.heading}>
        {check ? <CircleCheck aria-hidden size={19} /> : <CircleAlert aria-hidden size={19} />}
        <h2 id="file-news">{check ? 'You read the new buyer file' : 'The buyer changed a file'}</h2>
        <a href={notice.url} rel="noreferrer" target="_blank">
          Open the notice
        </a>
      </header>
      <ul className={styles.quotes}>
        {quotes.map((quote) => (
          <li key={quote}>
            <q>{quote}</q>
          </li>
        ))}
      </ul>

      {check ? (
        <div>
          <p className={styles.note}>{check.note}</p>
          <p className={styles.quiet}>Written on {formatDateTime(check.checkedAt)}</p>
        </div>
      ) : (
        <form className={styles.form} onSubmit={handleSubmit}>
          <p>
            The agent cannot open files on the buyer’s site. Add the file below and let the agent
            read it, or read it yourself and write what is different for your bid.
          </p>
          <label htmlFor="file-note">What is different?</label>
          <textarea
            className={styles.input}
            id="file-note"
            maxLength={1000}
            onChange={({ currentTarget }) => {
              setNote(currentTarget.value);
            }}
            value={note}
          />
          {checkFile.isError && (
            <p className={styles.error} role="alert">
              {checkFile.error.message}
            </p>
          )}
          <Button disabled={note.trim() === '' || checkFile.isPending} kind="main" type="submit">
            {checkFile.isPending ? 'Saving' : 'I read the new file'}
          </Button>
        </form>
      )}
    </section>
  );
}
