import type { ChangeResult } from '@tender/contract';
import styles from './comparison.module.css';
import { countWay, type Way } from './count-way';

const ways: { way: Way; name: string }[] = [
  { way: 'agent', name: 'Our agent' },
  { way: 'simple', name: 'One simple question' },
];

export function Comparison({ changes }: { changes: readonly ChangeResult[] }) {
  const columns = ways.map(({ name, way }) => ({ name, way, count: countWay(changes, way) }));

  return (
    <table className={styles.comparison}>
      <thead>
        <tr>
          <td />
          {columns.map(({ name, way }) => (
            <th key={way} scope="col">
              {name}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        <tr>
          <th scope="row">Important changes found</th>
          {columns.map(({ count: { found, missed }, way }) => (
            <td data-way={way} key={way}>
              <strong>{found}</strong> of {found + missed}
              <span aria-hidden className={styles.dots}>
                {Array.from({ length: found + missed }, (_, index) => (
                  <i data-is-found={index < found} key={index} />
                ))}
              </span>
            </td>
          ))}
        </tr>
        <tr>
          <th scope="row">Wrong alarms</th>
          {columns.map(({ count, way }) => (
            <td key={way}>
              <strong>{count.falseAlarms}</strong>
            </td>
          ))}
        </tr>
        <tr>
          <th scope="row">Quotes that the buyer never wrote</th>
          {columns.map(({ count, way }) => (
            <td key={way}>
              <strong>{count.withoutProof}</strong>
            </td>
          ))}
        </tr>
      </tbody>
    </table>
  );
}
