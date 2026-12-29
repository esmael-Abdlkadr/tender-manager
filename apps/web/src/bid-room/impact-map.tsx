import type { Bid } from '@tender/contract';
import { ArrowRight, FileText } from 'lucide-react';
import { Link } from 'react-router';
import { readSources } from '../bid/bid-sources';
import { type BuyerChange, usesSource } from '../bid/buyer-change';
import { formatValue } from '../bid/format-value';
import { toPlainText } from '../bid/sentence';
import { StatusLabel } from '../ui/status-label';
import { type Connection, drawConnections, mapWidth } from './connections';
import styles from './impact-map.module.css';

type ImpactMapProps = {
  change: BuyerChange;
  selectedId: string | undefined;
  sources: Pick<Bid, 'facts' | 'rules'>;
};

const rowHeight = 84;
const notice = { id: 'notice' };

export function ImpactMap({ change, selectedId, sources }: ImpactMapProps) {
  const { hitPromises, rules } = change;
  const sourceById = readSources(sources);
  const height = Math.max(rules.length, hitPromises.length) * rowHeight;
  const selected = hitPromises.find(({ id }) => id === selectedId);
  const isActiveRule = (ruleId: string) => selected !== undefined && usesSource(selected, ruleId);

  return (
    <div className={styles.map} style={{ '--map-height': `${height}px` }}>
      <div aria-hidden className={styles.notice}>
        <FileText size={20} strokeWidth={1.75} />
      </div>

      <Lines
        connections={drawConnections([notice], rules, height, () => true)}
        height={height}
        isActive={({ toId }) => isActiveRule(toId)}
        step={0}
      />

      <ol aria-label="Changed rules" className={styles.rules}>
        {rules.map((rule, index) => (
          <li
            className={styles.rule}
            data-is-active={isActiveRule(rule.id)}
            key={rule.id}
            style={{ '--order': index, '--step': 1 }}
          >
            <h3>{rule.title}</h3>
            <p>
              {rule.before && <del>{formatValue(rule.before)}</del>}
              <ArrowRight aria-label="is now" size={13} />
              <ins>{formatValue(rule.value)}</ins>
            </p>
          </li>
        ))}
      </ol>

      <Lines
        connections={drawConnections(rules, hitPromises, height, (rule, promise) =>
          usesSource(promise, rule.id),
        )}
        height={height}
        isActive={({ toId }) => toId === selected?.id}
        step={2}
      />

      <ol aria-label="Promises that the change hits" className={styles.promises}>
        {hitPromises.map((promise, index) => (
          <li key={promise.id} style={{ '--order': index, '--step': 3 }}>
            <Link
              aria-current={promise.id === selectedId}
              className={styles.promise}
              preventScrollReset
              to={`?promise=${promise.id}`}
            >
              <strong>{toPlainText(promise.title, sourceById)}</strong>
              <StatusLabel kind={promise.status.kind} />
            </Link>
          </li>
        ))}
      </ol>
    </div>
  );
}

type LinesProps = {
  connections: Connection[];
  height: number;
  isActive: (connection: Connection) => boolean;
  step: number;
};

function Lines({ connections, height, isActive, step }: LinesProps) {
  return (
    <svg
      aria-hidden="true"
      className={styles.lines}
      preserveAspectRatio="none"
      viewBox={`0 0 ${mapWidth} ${height}`}
    >
      {connections.map((connection, index) => (
        <path
          d={connection.path}
          data-is-active={isActive(connection)}
          key={`${connection.fromId}-${connection.toId}`}
          style={{ '--order': index, '--step': step }}
        />
      ))}
    </svg>
  );
}
