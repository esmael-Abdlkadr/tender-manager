import type { WatchedContract } from '@tender/contract';
import { Link } from 'react-router';
import { EmailDetails } from '../activity/email-details';
import { ContractDetails } from './contract-details';
import styles from './watched-contracts.module.css';

type WatchedContractsProps = { contracts: readonly WatchedContract[] };

export function WatchedContracts({ contracts }: WatchedContractsProps) {
  if (contracts.length === 0) {
    return null;
  }
  return (
    <section aria-labelledby="watched" className={styles.watched}>
      <header>
        <h2 id="watched">Jobs that are not posted yet</h2>
        <p>Each time the agent works, it looks if one of these buyers posted a new tender.</p>
      </header>
      <ul>
        {contracts.map((contract) => (
          <li key={contract.id}>
            <ContractDetails contract={contract} />
            {contract.isPosted && (
              <p className={styles.posted}>
                The tender is open now. <Link to="/tenders">See the new tenders</Link>
              </p>
            )}
            {contract.email && <EmailDetails email={contract.email} />}
          </li>
        ))}
      </ul>
    </section>
  );
}
