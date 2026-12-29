import type { GivenProof, WeakBid } from '@tender/contract';
import { type SubmitEvent, useId, useState } from 'react';
import { Button } from '../ui/button';
import styles from './proof-form.module.css';

const mostLetters = 300;

type ProofFormProps = {
  bids: readonly WeakBid[];
  isPending: boolean;
  onGive: (proofs: GivenProof[]) => void;
};

export function ProofForm({ bids, isPending, onGive }: ProofFormProps) {
  const [words, setWords] = useState<Record<string, string>>({});
  const formId = useId();
  const proofs = bids
    .flatMap(({ gaps }) => gaps)
    .map(({ objectionId }) => ({ objectionId, words: words[objectionId]?.trim() ?? '' }))
    .filter((proof) => proof.words !== '');

  function handleSubmit(event: SubmitEvent) {
    event.preventDefault();
    onGive(proofs);
  }

  return (
    <form className={styles.form} onSubmit={handleSubmit}>
      {bids.map(({ gaps, tender }) => (
        <fieldset className={styles.bid} key={gaps[0]?.objectionId}>
          <legend>{tender}</legend>
          {gaps.map(({ objectionId, promise, reason }) => (
            <div className={styles.gap} key={objectionId}>
              <label htmlFor={`${formId}-${objectionId}`}>{promise}</label>
              <p>{reason}</p>
              <textarea
                id={`${formId}-${objectionId}`}
                maxLength={mostLetters}
                onChange={({ currentTarget: { value } }) => {
                  setWords((current) => ({ ...current, [objectionId]: value }));
                }}
                placeholder="One true sentence about our work"
                rows={1}
                value={words[objectionId] ?? ''}
              />
            </div>
          ))}
        </fieldset>
      ))}
      <Button disabled={proofs.length === 0 || isPending} kind="main" type="submit">
        {isPending ? 'Sending' : 'Use this in the bids'}
      </Button>
    </form>
  );
}
