import type { Fact } from '@tender/contract';
import { formatValue } from '@tender/text';
import { LockKeyhole, Pencil } from 'lucide-react';
import { type SubmitEvent, useState } from 'react';
import { Link } from 'react-router';
import { Button } from '../ui/button';
import { readInputRules, readInputText, toInputText } from './fact-input';
import styles from './fact-row.module.css';
import { useChangeFact } from './use-change-fact';

type FactRowProps = { fact: Fact; usedIn: { id: string; title: string }[] };

const comparesBids = new Set(['weeks-between-starts']);

export function FactRow({ fact, usedIn }: FactRowProps) {
  const [typedText, setTypedText] = useState<string | null>(null);
  const changeFact = useChangeFact(fact);
  const { kind } = fact.value;
  const typedValue = typedText === null ? null : readInputText(typedText, kind);

  function handleSubmit(event: SubmitEvent) {
    event.preventDefault();
    if (!typedValue) {
      return;
    }
    if (typedText === toInputText(fact.value)) {
      closeForm();
      return;
    }
    changeFact.mutate(typedValue, { onSuccess: closeForm });
  }

  function closeForm() {
    setTypedText(null);
    changeFact.reset();
  }

  return (
    <tr>
      <th scope="row">
        {fact.title}
        {fact.isPrivate && (
          <small className={styles.private}>
            <LockKeyhole aria-hidden size={12} />
            Private: the buyer and the AI never see it
          </small>
        )}
      </th>
      <td>
        {typedText === null ? (
          <span className={styles.value}>
            {formatValue(fact.value)}
            <button
              aria-label={`Change ${fact.title}`}
              className={styles.edit}
              onClick={() => {
                setTypedText(toInputText(fact.value));
              }}
              type="button"
            >
              <Pencil aria-hidden size={14} />
            </button>
          </span>
        ) : (
          <form className={styles.form} onSubmit={handleSubmit}>
            <input
              {...readInputRules(fact)}
              aria-label={fact.title}
              autoFocus
              className={styles.input}
              onChange={({ currentTarget }) => {
                setTypedText(currentTarget.value);
              }}
              value={typedText}
            />
            <Button disabled={!typedValue || changeFact.isPending} kind="main" type="submit">
              {changeFact.isPending ? 'Saving' : 'Save'}
            </Button>
            <Button disabled={changeFact.isPending} onClick={closeForm}>
              Cancel
            </Button>
          </form>
        )}
        {changeFact.isError && (
          <p className={styles.error} role="alert">
            {changeFact.error.message}
          </p>
        )}
      </td>
      <td className={styles.usedIn}>
        {usedIn.length === 0 && (comparesBids.has(fact.id) ? 'Comparing all bids' : 'Not used yet')}
        {usedIn.map(({ id, title }) => (
          <Link key={id} to={`/bid?promise=${id}`}>
            {title}
          </Link>
        ))}
      </td>
    </tr>
  );
}
