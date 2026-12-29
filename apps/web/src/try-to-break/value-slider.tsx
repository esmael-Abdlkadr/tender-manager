import { useId } from 'react';
import type { TriedSlider } from './try-bid';
import styles from './value-slider.module.css';

type ValueSliderProps = { onMove: (amount: number) => void; slider: TriedSlider };

export function ValueSlider({ onMove, slider }: ValueSliderProps) {
  const id = useId();
  const { amount, describe, isWorking, max, min, start, step, title, working } = slider;
  const centerOf = (value: number) =>
    `calc(var(--thumb) / 2 + (100% - var(--thumb)) * ${(value - min) / (max - min)})`;

  return (
    <li className={styles.slider} data-is-working={isWorking}>
      <label className={styles.title} htmlFor={id}>
        {title}
      </label>
      <output className={styles.value} htmlFor={id}>
        {describe(amount)}
      </output>
      <input
        aria-describedby={`${id}-range`}
        aria-valuetext={describe(amount)}
        className={styles.input}
        id={id}
        max={max}
        min={min}
        onChange={(event) => {
          onMove(event.target.valueAsNumber);
        }}
        step={step}
        style={{
          '--start': centerOf(start),
          '--from': !working || working.from === min ? '0%' : centerOf(working.from),
          '--to': !working ? '0%' : working.to === max ? '100%' : centerOf(working.to),
        }}
        type="range"
        value={amount}
      />
      <p className={styles.range} id={`${id}-range`}>
        {describeRange(slider)}
      </p>
    </li>
  );
}

function describeRange({ describe, max, min, working }: TriedSlider): string {
  if (!working) {
    return 'No value works with the other facts.';
  }
  const { from, to } = working;
  if (from === min) {
    return to === max ? 'Every value works.' : `Works up to ${describe(to)}`;
  }
  return to === max
    ? `Works from ${describe(from)}`
    : `Works from ${describe(from)} to ${describe(to)}`;
}
