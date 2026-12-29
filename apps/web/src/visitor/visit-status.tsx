import { useVisit } from './use-visit';
import styles from './visit-status.module.css';

const messages = {
  pending: 'Waking up the server. This can take a minute.',
  error: 'The server does not answer. Try again in a minute.',
  success: 'Server is ready',
};

export function VisitStatus() {
  const { status } = useVisit();

  return (
    <p className={styles.status} data-status={status} role="status">
      {messages[status]}
    </p>
  );
}
