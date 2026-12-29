import type { WeakBid } from '@tender/contract';
import { formatGapCount } from '@tender/text';
import { useParams } from 'react-router';
import { GuestPage } from '../ui/guest-page';
import { Verdict } from '../ui/verdict';
import { ProofForm } from './proof-form';
import styles from './proof-page.module.css';
import { useAnswerProofs, useAskedProofs } from './use-asked-proofs';

export function ProofPage() {
  const { requestId = '' } = useParams();
  const { data: asked, error } = useAskedProofs(requestId);

  return (
    <GuestPage>
      {asked ? (
        <Request bids={asked.bids} requestId={requestId} />
      ) : (
        <Verdict title={error ? 'This question cannot be shown' : 'Loading'} tone="open">
          {error ? error.message : 'One moment, please.'}
        </Verdict>
      )}
    </GuestPage>
  );
}

type RequestProps = { bids: readonly WeakBid[]; requestId: string };

function Request({ bids, requestId }: RequestProps) {
  const answer = useAnswerProofs(requestId);

  if (bids.length === 0) {
    return (
      <Verdict title="Thank you" tone="good">
        I need nothing more now. A person reads every answer before it goes into a bid.
      </Verdict>
    );
  }
  return (
    <>
      <Verdict title="What can prove this?" tone="open">
        I have no proof for {formatGapCount(bids)}. One true sentence for each is enough.
      </Verdict>
      <div className={styles.proofs}>
        <ProofForm bids={bids} isPending={answer.isPending} onGive={answer.mutate} />
        {answer.isError && (
          <p className={styles.error} role="alert">
            {answer.error.message}
          </p>
        )}
      </div>
    </>
  );
}
