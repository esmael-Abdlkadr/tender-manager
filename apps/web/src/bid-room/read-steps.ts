import type { Bid, Job } from '@tender/contract';
import type { BuyerChange } from '../bid/buyer-change';
import { formatCount } from '../text/format';
import type { AgentStep } from './agent-steps';

export function readReviewSteps({ promises, readiness }: Bid, { rules }: BuyerChange): AgentStep[] {
  const openCount = readiness.openPromises.length;

  return [
    { title: 'Read the buyer’s message', state: 'done' },
    { title: `Found ${formatCount(rules.length, 'changed rule')}`, state: 'done' },
    { title: `Checked ${formatCount(promises.length, 'promise')}`, state: 'done' },
    openCount === 0
      ? { title: 'You approved every new answer', state: 'done' }
      : { title: `Waiting for you: ${formatCount(openCount, 'answer')}`, state: 'active' },
  ];
}

export function readWritingSteps({ state }: Job): AgentStep[] {
  const isChecking = state === 'checking';

  return [
    { title: 'Read the rule and our facts', state: state === 'waiting' ? 'active' : 'done' },
    { title: 'Write the sentence', state: readWritingState(state) },
    { title: 'Look for promises that no fact proves', state: isChecking ? 'active' : 'waiting' },
  ];
}

function readWritingState(state: Job['state']): AgentStep['state'] {
  switch (state) {
    case 'waiting':
      return 'waiting';
    case 'writing':
      return 'active';
    case 'checking':
    case 'done':
    case 'failed':
      return 'done';
  }
}
