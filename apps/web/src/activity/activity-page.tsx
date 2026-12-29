import { ActivityItem } from './activity-item';
import styles from './activity-page.module.css';
import { useActivity } from './use-activity';

export function ActivityPage() {
  const { data: entries, error } = useActivity();

  if (error) {
    return (
      <p className={styles.error} role="alert">
        The activity cannot be shown. {error.message}
      </p>
    );
  }
  if (!entries) {
    return <p className={styles.quiet}>Loading the activity.</p>;
  }
  return (
    <ol className={styles.list}>
      {entries.map((entry) => (
        <ActivityItem entry={entry} key={entry.id} />
      ))}
    </ol>
  );
}
