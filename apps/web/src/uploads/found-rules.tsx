import type { FoundRule } from '@tender/contract';
import { formatCount, formatValue } from '@tender/text';
import { ArrowRight } from 'lucide-react';
import { type SubmitEvent, useState } from 'react';
import { Button } from '../ui/button';
import styles from './found-rules.module.css';
import { useFileRules } from './use-uploads';

type FoundRulesProps = { rules: readonly FoundRule[]; uploadId: string };

export function FoundRules({ rules, uploadId }: FoundRulesProps) {
  const [skippedIds, setSkippedIds] = useState<readonly string[]>([]);
  const fileRules = useFileRules();
  const ruleIds = rules.map(({ id }) => id).filter((id) => !skippedIds.includes(id));

  function handleSubmit(event: SubmitEvent) {
    event.preventDefault();
    fileRules.mutate({ uploadId, ruleIds });
  }

  return (
    <form className={styles.form} onSubmit={handleSubmit}>
      <ul aria-label="Rules in this file" className={styles.rules}>
        {rules.map(({ before, id, otherWay, quotes, title, value }) => (
          <li className={styles.rule} key={id}>
            <label className={styles.choice}>
              <input
                checked={!skippedIds.includes(id)}
                onChange={({ currentTarget }) => {
                  setSkippedIds(
                    currentTarget.checked
                      ? skippedIds.filter((skippedId) => skippedId !== id)
                      : [...skippedIds, id],
                  );
                }}
                type="checkbox"
              />
              <strong>{title}</strong>
              <span className={styles.value}>
                {before ? <del>{formatValue(before)}</del> : 'New rule'}
                <ArrowRight aria-label="is now" size={13} />
                <ins>{formatValue(value)}</ins>
              </span>
            </label>
            {[...quotes, ...(otherWay ? [otherWay] : [])].map(({ sectionId, text }) => (
              <p className={styles.quote} key={`${sectionId}-${text}`}>
                <q>{text}</q> <span>{formatPage(sectionId)}</span>
              </p>
            ))}
          </li>
        ))}
      </ul>
      {fileRules.isError && (
        <p className={styles.error} role="alert">
          {fileRules.error.message}
        </p>
      )}
      <Button
        disabled={ruleIds.length === 0 || fileRules.isPending || fileRules.isSuccess}
        kind="main"
        type="submit"
      >
        Use {formatCount(ruleIds.length, 'rule')} in this bid
      </Button>
      <p className={styles.quiet}>Nothing in the bid changes before you use them.</p>
    </form>
  );
}

function formatPage(sectionId: string): string {
  return sectionId.replace('page-', 'Page ');
}
