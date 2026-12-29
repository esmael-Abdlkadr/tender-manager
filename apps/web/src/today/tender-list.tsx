import type { JudgedTender } from '@tender/contract';
import { formatCount, formatDecision, formatTimeLeft, formatValue } from '@tender/text';
import { Link } from 'react-router';
import { decisionTones } from './decision-tones';
import styles from './tender-list.module.css';

type TenderListProps = {
  otherTenders: number;
  selectedId: string | undefined;
  tenders: readonly JudgedTender[];
};

export function TenderList({ otherTenders, selectedId, tenders }: TenderListProps) {
  return (
    <>
      {tenders.length > 0 && (
        <ul className={styles.list}>
          {tenders.map(({ buyer, closesAt, decision, hasVat, id, isOurBid, title, value }) => (
            <li key={id}>
              <Link
                aria-current={id === selectedId ? 'true' : undefined}
                preventScrollReset
                to={`?tender=${id}`}
              >
                <span className={styles.decision} data-tone={decisionTones[decision]}>
                  {formatDecision(decision)}
                </span>
                <span className={styles.name}>
                  <strong>{title}</strong>
                  <small>
                    {buyer}
                    {isOurBid && <em>Our bid</em>}
                  </small>
                </span>
                <span className={styles.facts}>
                  {value ? `${formatValue(value)}${hasVat ? ' with VAT' : ''}` : 'No value given'}
                  <small>{formatTimeLeft(closesAt, new Date())}</small>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <p className={styles.others}>
        {tenders.length === 0 && 'No open tender fits this goal. '}
        {otherTenders > 0 &&
          `${formatCount(otherTenders, 'other open software tender')} outside of this goal.`}
      </p>
    </>
  );
}
