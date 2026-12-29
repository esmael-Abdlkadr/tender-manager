import type { Bid, Rule } from '@tender/contract';
import { canStart, promiseStatus, withCurrentVersions } from '@tender/engine';
import { formatReason, formatValue, restorePlaces } from '@tender/text';
import { FilePlus2 } from 'lucide-react';
import { type SubmitEvent, useState } from 'react';
import { type BidSources, readSources } from '../bid/bid-sources';
import { listPlaces } from '../bid/places';
import { useAnswerRule } from '../bid/use-bid';
import { Button } from '../ui/button';
import styles from './new-rules.module.css';

export function NewRules({ bid }: { bid: Bid }) {
  const { notice, readiness, rules } = bid;
  const sources = readSources(bid);
  const newRules = rules.filter(({ id }) => readiness.unansweredRules.includes(id));

  if (newRules.length === 0) {
    return null;
  }
  return (
    <section aria-labelledby="new-rules" className={styles.section}>
      <header className={styles.heading}>
        <FilePlus2 aria-hidden size={19} />
        <h2 id="new-rules">New rules without an answer</h2>
      </header>
      <ul className={styles.rules}>
        {newRules.map((rule) => (
          <NewRule
            key={`${rule.id}-${rule.version}`}
            now={new Date(notice.publishedAt)}
            rule={rule}
            sources={sources}
          />
        ))}
      </ul>
    </section>
  );
}

type NewRuleProps = { now: Date; rule: Rule; sources: BidSources };

function NewRule({ now, rule, sources }: NewRuleProps) {
  const [text, setText] = useState('');
  const answerRule = useAnswerRule();
  const { id, quotes, title, value, version } = rule;

  const sentence = restorePlaces(text.trim(), listPlaces([id], sources), sources);
  const wording = withCurrentVersions(
    { sentence, checks: [], sourceVersions: { [id]: version } },
    sources,
  );
  const status = promiseStatus({ wording, isApproved: true }, sources, now);
  const isAllowed = canStart(status);

  function handleSubmit(event: SubmitEvent) {
    event.preventDefault();
    answerRule.mutate({ ruleId: id, sentence, sourceVersions: wording.sourceVersions });
  }

  return (
    <li className={styles.rule}>
      <h3>
        {title} <span>{formatValue(value)}</span>
      </h3>
      {quotes.map((quote) => (
        <p className={styles.quote} key={quote.text}>
          <q>{quote.text}</q>
        </p>
      ))}
      <form className={styles.form} onSubmit={handleSubmit}>
        <label htmlFor={`answer-${id}`}>Our answer</label>
        <textarea
          className={styles.input}
          id={`answer-${id}`}
          maxLength={2000}
          onChange={({ currentTarget }) => {
            setText(currentTarget.value);
          }}
          value={text}
        />
        {!isAllowed && (
          <ul className={styles.problems} role="status">
            {status.reasons.map((reason) => (
              <li key={JSON.stringify(reason)}>{formatReason(reason, sources)}</li>
            ))}
          </ul>
        )}
        {answerRule.isError && (
          <p className={styles.error} role="alert">
            {answerRule.error.message}
          </p>
        )}
        <Button
          disabled={sentence === '' || !isAllowed || answerRule.isPending}
          kind="main"
          type="submit"
        >
          {answerRule.isPending ? 'Saving' : 'Approve our answer'}
        </Button>
      </form>
    </li>
  );
}
