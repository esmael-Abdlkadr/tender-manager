import { RotateCcw } from 'lucide-react';
import { useState } from 'react';
import { useBid } from '../bid/use-bid';
import { Button } from '../ui/button';
import { type Moves, tryBid } from './try-bid';
import styles from './try-page.module.css';
import { TriedPromises } from './tried-promises';
import { ValueSlider } from './value-slider';
import { Verdict } from './verdict';

const noMoves: Moves = {};

export function TryPage() {
  const bid = useBid();
  const [moves, setMoves] = useState(noMoves);
  const { promises, sliders, sources } = tryBid(bid, moves);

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
        <Verdict promises={promises} />
        <TriedPromises promises={promises} sources={sources} />
      </aside>
    </div>
  );
}
