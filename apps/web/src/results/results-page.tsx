import { resultsSchema } from '@tender/contract';
import { formatCount } from '@tender/text';
import { Page } from '../ui/page';
import { Comparison } from './comparison';
import resultsFile from './results.json';
import styles from './results-page.module.css';
import { TestedChange } from './tested-change';

const { changes, model, plannedFinal } = resultsSchema.parse(resultsFile);
const finalChanges = changes.filter(({ group }) => group === 'final');
const practiceChanges = changes.filter(({ group }) => group === 'practice');
const missingCount = plannedFinal - finalChanges.length;

export function ResultsPage() {
  return (
    <Page
      intro="A person marks the important changes in real tenders by hand, before any AI sees them. Then we ask two ways what changed: our agent, and one simple question with both versions of the tender."
      title="Results"
    >
      {finalChanges.length === 0 ? (
        <p className={styles.empty}>
          The final test did not run yet, so there are no numbers to show.
        </p>
      ) : (
        <>
          <section aria-labelledby="final-test" className={styles.section}>
            <h2 id="final-test">
              Final test, {finalChanges.length} of {formatCount(plannedFinal, 'tender')}
            </h2>
            {missingCount > 0 && (
              <p className={styles.missing}>
                The free Gemini calls of the day ended before both ways answered the other{' '}
                {missingCount}. This is too small to say which way is better.
              </p>
            )}
            <p className={styles.quiet}>
              We did not change anything after we saw the answers. Both ways used {model}. We show
              every mistake below.
            </p>
            <Comparison changes={finalChanges} />
          </section>
          <section aria-labelledby="every-tender" className={styles.section}>
            <h2 id="every-tender">Every tender in the final test</h2>
            {finalChanges.map((change) => (
              <TestedChange change={change} key={change.tenderId} />
            ))}
          </section>
        </>
      )}
      {practiceChanges.length > 0 && (
        <section aria-labelledby="practice" className={styles.section}>
          <h2 id="practice">Practice, {formatCount(practiceChanges.length, 'tender')}</h2>
          <p className={styles.quiet}>We looked at these answers before the final test.</p>
          <Comparison changes={practiceChanges} />
        </section>
      )}
    </Page>
  );
}
