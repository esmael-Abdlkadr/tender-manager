import type { Morning, Shift } from '@tender/contract';
import { formatAgo } from '@tender/text';
import { Play } from 'lucide-react';
import { useStartShift, useWorkAlone } from '../decisions/use-morning';
import { Button } from '../ui/button';
import glassRing from '../ui/glass-ring.webp';
import styles from './agent-shift.module.css';
import { ShiftSteps } from './shift-steps';

export function AgentShift({ morning }: { morning: Morning | undefined }) {
  const startShift = useStartShift();
  const workAlone = useWorkAlone();
  const shift = morning?.shift ?? null;
  const isWorking = startShift.isPending || shift?.state === 'working';
  const problem = startShift.error ?? workAlone.error;

  return (
    <aside aria-label="The agent" className={styles.panel} data-is-working={isWorking}>
      <header className={styles.agent}>
        <img alt="" className={styles.picture} height={720} src={glassRing} width={960} />
        <h2>Your agent</h2>
        <p role="status">{describeState(shift, isWorking)}</p>
        <div className={styles.start}>
          <Button
            disabled={isWorking || !morning}
            kind="main"
            onClick={() => {
              startShift.mutate();
            }}
          >
            <Play aria-hidden fill="currentColor" size={13} />
            {isWorking ? 'Working' : 'Let the agent work'}
          </Button>
        </div>
      </header>
      {problem && (
        <p className={styles.error} role="alert">
          {problem.message}
        </p>
      )}
      <ShiftSteps key={shift?.id} steps={shift?.steps ?? []} />
      <label className={styles.alone}>
        <input
          checked={(workAlone.isPending ? workAlone.variables : morning)?.worksAlone ?? false}
          disabled={!morning || workAlone.isPending}
          onChange={({ currentTarget }) => {
            workAlone.mutate({ worksAlone: currentTarget.checked });
          }}
          role="switch"
          type="checkbox"
        />
        <span>
          <strong>Work every night by itself</strong>
          <small>You get one email in the morning.</small>
        </span>
      </label>
    </aside>
  );
}

function describeState(shift: Shift | null, isWorking: boolean): string {
  if (isWorking) {
    return 'Working for you now';
  }
  if (!shift) {
    return 'Ready to work';
  }
  const time = formatAgo(shift.touchedAt, new Date());
  return shift.state === 'done' ? `Finished ${time}` : `Stopped ${time}. Start it again.`;
}
