import type { Bid } from '@tender/contract';
import { Gavel } from 'lucide-react';
import styles from './objections.module.css';

type ObjectionsProps = { objections: Bid['objections']; promiseId: string };

export function Objections({ objections, promiseId }: ObjectionsProps) {
  const open = objections.filter((item) => item.promiseId === promiseId && !item.isFixed);
  if (open.length === 0) {
    return null;
  }
  return (
    <section aria-label="What the buyer can say" className={styles.objections}>
      <h3>
        <Gavel aria-hidden size={15} />
        What the buyer can say
      </h3>
      {open.map(({ id, quote, reason }) => (
        <div key={id}>
          <p>{reason}</p>
          <blockquote>{quote}</blockquote>
        </div>
      ))}
    </section>
  );
}
