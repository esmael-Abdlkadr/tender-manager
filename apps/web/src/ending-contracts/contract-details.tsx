import type { EndingContract } from '@tender/contract';
import { formatDate, formatTimeLeft, formatValue, shortenTitle } from '@tender/text';
import styles from './contract-details.module.css';

export function ContractDetails({ contract }: { contract: EndingContract }) {
  const { buyer, endsAt, holder, price, title, url } = contract;

  return (
    <div className={styles.contract}>
      <strong>{buyer}</strong>
      <p className={styles.end}>
        <time dateTime={endsAt}>Ends {formatDate(endsAt)}</time>
        <small>{formatTimeLeft(endsAt, new Date())}</small>
      </p>
      <p className={styles.work}>
        <a href={url} rel="noreferrer" target="_blank">
          {shortenTitle(title)}
        </a>
        <small>
          {shortenTitle(holder)} has it now for {formatValue(price)}
        </small>
      </p>
    </div>
  );
}
