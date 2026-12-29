import { type Goal, goalSchema } from '@tender/contract';
import { type SubmitEvent, useState } from 'react';
import { Button } from '../ui/button';
import styles from './goal-form.module.css';
import { useChangeGoal } from './use-scout';

export function GoalForm({ goal }: { goal: Goal }) {
  const [about, setAbout] = useState(goal.about);
  const [words, setWords] = useState(goal.words);
  const [pounds, setPounds] = useState(formatPounds(goal.maximumPounds));
  const changeGoal = useChangeGoal();
  const maximumPounds = Number(pounds.replaceAll(',', ''));
  const typed = goalSchema.safeParse({ about, words, maximumPounds });
  const isNew =
    about.trim() !== goal.about ||
    words.trim() !== goal.words ||
    maximumPounds !== goal.maximumPounds;

  function handleSubmit(event: SubmitEvent) {
    event.preventDefault();
    if (typed.success && isNew) {
      changeGoal.mutate(typed.data);
    }
  }

  return (
    <form aria-label="Goal" className={styles.goal} onSubmit={handleSubmit}>
      <p>
        Find software contracts about{' '}
        <input
          aria-label="Words in the tender"
          maxLength={80}
          onChange={({ currentTarget }) => {
            setWords(currentTarget.value);
          }}
          placeholder="any topic"
          value={words}
        />{' '}
        up to{' '}
        <input
          aria-label="Highest contract value in GBP"
          className={styles.amount}
          inputMode="numeric"
          onChange={({ currentTarget }) => {
            setPounds(withCommas(currentTarget.value));
          }}
          value={pounds}
        />{' '}
        GBP
      </p>
      <label className={styles.about}>
        Our company, in our own words. The agent uses this to choose tenders.
        <textarea
          maxLength={400}
          onChange={({ currentTarget }) => {
            setAbout(currentTarget.value);
          }}
          rows={2}
          value={about}
        />
      </label>
      {isNew && (
        <Button disabled={!typed.success || changeGoal.isPending} kind="main" type="submit">
          {changeGoal.isPending ? 'Looking' : 'Change goal'}
        </Button>
      )}
      {isNew && !typed.success && (
        <p className={styles.error}>Type an amount from 1,000 to 1,000,000,000 GBP.</p>
      )}
      {changeGoal.isError && (
        <p className={styles.error} role="alert">
          {changeGoal.error.message}
        </p>
      )}
    </form>
  );
}

function withCommas(typedText: string): string {
  const digits = typedText.replace(/\D/g, '').slice(0, 10);
  return digits === '' ? '' : formatPounds(Number(digits));
}

function formatPounds(pounds: number): string {
  return pounds.toLocaleString('en-GB');
}
