import { RotateCcw } from 'lucide-react';
import { useState } from 'react';
import { useBid } from '../bid/use-bid';
import { formatCount } from '@tender/text';
import { Button } from '../ui/button';
import { Verdict } from '../ui/verdict';
import { type Moves, type TriedPromise, tryBid } from './try-bid';
import styles from './try-page.module.css';
import { TriedPromises } from './tried-promises';
import { ValueSlider } from './value-slider';

const noMoves: Moves = {};

export function TryPage() {
  const bid = useBid();
  const [moves, setMoves] = useState(noMoves);
  const { promises, sliders, sources } = tryBid(bid, moves);
  const brokenCount = countOf(promises, 'broken');

  return (
    <div className={styles.page}>
      <section className={styles.work}>
        <header className={styles.heading}>
          <h1>Try to break it</h1>
          <Button
            disabled={moves === noMoves}
            onClick={() => {
              setMoves(noMoves);
            }}
          >
            <RotateCcw aria-hidden size={15} />
            Start again
          </Button>
        </header>
        <p className={styles.intro}>
          Move a value and see which promises break. This is a copy of the bid with every suggested
          answer approved, so the real bid stays the same.
        </p>
        <ul className={styles.sliders}>
          {sliders.map((slider) => (
            <ValueSlider
              key={slider.id}
              onMove={(amount) => {
                setMoves({ ...moves, [slider.id]: amount });
              }}
              slider={slider}
            />
          ))}
        </ul>
      </section>
      <aside aria-label="Result" className={styles.result}>
        <Verdict
          title={
            brokenCount > 0 ? `${formatCount(brokenCount, 'promise')} broken` : 'Nothing is broken'
          }
          tone={brokenCount > 0 ? 'bad' : 'good'}
        >
          {describeOthers(promises)}
        </Verdict>
        <TriedPromises promises={promises} sources={sources} />
      </aside>
    </div>
  );
}

function describeOthers(promises: readonly TriedPromise[]): string {
  const unwrittenCount = countOf(promises, 'notWritten');
  const checkCount = countOf(promises, 'checkAgain');
  const safeCount = countOf(promises, 'safe');

  if (unwrittenCount > 0) {
    return `${formatCount(unwrittenCount, 'question')} without an answer, ${safeCount} safe`;
  }
  return checkCount > 0
    ? `${formatCount(checkCount, 'promise')} to check again, ${safeCount} safe`
    : `${safeCount} of ${formatCount(promises.length, 'promise')} safe`;
}

function countOf(promises: readonly TriedPromise[], kind: TriedPromise['kind']): number {
  return promises.filter((promise) => promise.kind === kind).length;
}
