import type { Fact } from '@tender/contract';
import { LockKeyhole, Pencil } from 'lucide-react';
import { type SubmitEvent, useState } from 'react';
import { Link } from 'react-router';
import { formatValue } from '../bid/format-value';
import { Button } from '../ui/button';
import { inputKinds, readInputText, toInputText } from './fact-input';
import styles from './fact-row.module.css';
import { useChangeFact } from './use-change-fact';

type FactRowProps = { fact: Fact; usedIn: { id: string; title: string }[] };

export function FactRow({ fact, usedIn }: FactRowProps) {
  const [typedText, setTypedText] = useState<string | null>(null);
  const changeFact = useChangeFact(fact);
  const { kind } = fact.value;
  const typedValue = typedText === null ? null : readInputText(typedText, kind);

  function handleSubmit(event: SubmitEvent) {
    event.preventDefault();
    if (typedValue) {
      changeFact.mutate(typedValue, {
        onSuccess: () => {
          setTypedText(null);
        },
      });
    }
  }

  return (
    <tr>
      <th scope="row">
        {fact.title}
        {fact.isPrivate && (
          <small className={styles.private}>
            <LockKeyhole aria-hidden size={12} />
            Private: the buyer and the agent never see it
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
              aria-label={fact.title}
              autoFocus
              className={styles.input}
              onChange={({ currentTarget }) => {
                setTypedText(currentTarget.value);
              }}
              step="any"
              type={inputKinds[kind]}
              value={typedText}
            />
            <Button disabled={!typedValue || changeFact.isPending} kind="main" type="submit">
              {changeFact.isPending ? 'Saving' : 'Save'}
            </Button>
            <Button
              onClick={() => {
                setTypedText(null);
              }}
            >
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
        {usedIn.length === 0 && 'Not used yet'}
        {usedIn.map(({ id, title }) => (
          <Link key={id} to={`/bid?promise=${id}`}>
            {title}
          </Link>
        ))}
      </td>
    </tr>
  );
}
