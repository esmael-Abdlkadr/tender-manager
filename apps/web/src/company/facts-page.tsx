import { usesSource } from '../bid/buyer-change';
import { readSources } from '../bid/bid-sources';
import { toPlainText } from '../bid/sentence';
import { useBid } from '../bid/use-bid';
import { Page } from '../ui/page';
import { FactRow } from './fact-row';
import styles from './facts-page.module.css';

export function FactsPage() {
  const { facts, promises, rules } = useBid();
  const sources = readSources({ facts, rules });

  return (
    <Page
      intro="Every number about your company comes from this list. Change one and see which promises it breaks. All values are test data."
      title="Company facts"
    >
      <table className={styles.table}>
        <thead>
          <tr>
            <th scope="col">Fact</th>
            <th scope="col">Value</th>
            <th scope="col">Used in</th>
          </tr>
        </thead>
        <tbody>
          {facts.map((fact) => (
            <FactRow
              fact={fact}
              key={fact.id}
              usedIn={promises
                .filter((promise) => usesSource(promise, fact.id))
                .map(({ id, title }) => ({ id, title: toPlainText(title, sources) }))}
            />
          ))}
        </tbody>
      </table>
    </Page>
  );
}
