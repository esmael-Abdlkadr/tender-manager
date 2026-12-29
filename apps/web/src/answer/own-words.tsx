import type { AnswerReading, HelperAnswer } from '@tender/contract';
import { formatValue } from '@tender/text';
import { type SubmitEvent, useId, useState } from 'react';
import { Button } from '../ui/button';
import styles from './own-words.module.css';
import { type AnswerQuestion, useReadAnswer } from './use-asked-question';

const mostLetters = 500;

type OwnWordsProps = {
  answer: AnswerQuestion;
  label: string;
  questionId: string;
};

export function OwnWords({ answer, label, questionId }: OwnWordsProps) {
  const [words, setWords] = useState('');
  const fieldId = useId();
  const read = useReadAnswer(questionId);
  const understood = read.data && toAnswer(read.data, words.trim());

  function handleSubmit(event: SubmitEvent) {
    event.preventDefault();
    read.mutate({ words });
  }

  if (read.data && understood) {
    return (
      <div className={styles.reading} role="status">
        <p>I understood:</p>
        <strong>{describeReading(read.data)}</strong>
        <div className={styles.actions}>
          <Button
            disabled={answer.isPending}
            kind="main"
            onClick={() => {
              answer.mutate(understood);
            }}
          >
            Yes, that is right
          </Button>
          <Button
            disabled={answer.isPending}
            onClick={() => {
              read.reset();
            }}
          >
            Change the words
          </Button>
        </div>
      </div>
    );
  }
  return (
    <form className={styles.form} onSubmit={handleSubmit}>
      <label htmlFor={fieldId}>{label}</label>
      <textarea
        id={fieldId}
        maxLength={mostLetters}
        onChange={({ currentTarget }) => {
          setWords(currentTarget.value);
        }}
        placeholder="For example: that is too late for us, but 15 May is possible."
        rows={2}
        value={words}
      />
      {read.data?.kind === 'unclear' && (
        <p className={styles.problem} role="alert">
          I am not sure what this means. Please write one exact day or number.
        </p>
      )}
      {read.isError && (
        <p className={styles.problem} role="alert">
          {read.error.message}
        </p>
      )}
      <Button disabled={words.trim() === '' || read.isPending} type="submit">
        {read.isPending ? 'Reading' : 'Send my words'}
      </Button>
    </form>
  );
}

function toAnswer(reading: AnswerReading, words: string): HelperAnswer | null {
  switch (reading.kind) {
    case 'yes':
      return { isAgreed: true, offer: null, words };
    case 'no':
      return { isAgreed: false, offer: null, words };
    case 'offer':
      return { isAgreed: false, offer: reading.value, words };
    case 'unclear':
      return null;
  }
}

function describeReading(reading: AnswerReading): string {
  switch (reading.kind) {
    case 'yes':
      return 'Yes, it is possible.';
    case 'no':
      return 'No, it is not possible.';
    case 'offer':
      return `${formatValue(reading.value)} is possible.`;
    case 'unclear':
      return '';
  }
}
