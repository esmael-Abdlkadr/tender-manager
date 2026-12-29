import type { ActivityEntry, EmailState } from '@tender/contract';
import { Button } from '../ui/button';
import styles from './email-details.module.css';
import { useSendEmail } from './use-activity';

const messages: Record<EmailState, string> = {
  waiting: 'Sending',
  sending: 'Sending',
  sent: 'Sent to our test inbox',
  unsure: 'We are not sure that it was sent. Look in the inbox before you send it again.',
  failed: 'It was not sent.',
  limitReached: 'It was not sent. The demo reached its limit of emails for today.',
  notConnected: 'It was not sent. Email is not connected here.',
};

const canSend = new Set<EmailState>(['unsure', 'failed']);

type EmailDetailsProps = { email: Extract<ActivityEntry, { kind: 'email' }> };

export function EmailDetails({ email }: EmailDetailsProps) {
  const sendEmail = useSendEmail();
  const { body, id, state, subject } = email;

  return (
    <div className={styles.email}>
      <p className={styles.state} data-state={state} role="status">
        {messages[state]}
      </p>
      <details className={styles.letter}>
        <summary>{subject}</summary>
        <p className={styles.body}>{body}</p>
      </details>
      {canSend.has(state) && (
        <Button
          disabled={sendEmail.isPending}
          onClick={() => {
            sendEmail.mutate(id);
          }}
        >
          Send it again
        </Button>
      )}
      {sendEmail.isError && (
        <p className={styles.error} role="alert">
          {sendEmail.error.message}
        </p>
      )}
    </div>
  );
}
