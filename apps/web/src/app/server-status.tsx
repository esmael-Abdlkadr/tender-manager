import { useServerStatus } from '../bid/use-bid';
import styles from './server-status.module.css';

const messages = {
  pending: 'Waking up the server. This can take a minute.',
  error: 'The server does not answer. Try again in a minute.',
  success: 'Server is ready',
};

export function ServerStatus() {
  const status = useServerStatus();

  return (
    <p className={styles.status} data-status={status} role="status">
      {messages[status]}
    </p>
  );
}
