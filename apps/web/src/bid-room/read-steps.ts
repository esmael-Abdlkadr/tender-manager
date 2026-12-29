import type { Bid, FirstDraft, Job } from '@tender/contract';
import { formatCount } from '@tender/text';
import type { BuyerChange } from '../bid/buyer-change';
import type { AgentStep } from './agent-steps';

export function readFirstDraftSteps(
  state: FirstDraft['state'],
  { openPromises }: Bid['readiness'],
): AgentStep[] {
  const isFinished = state === 'done' || state === 'failed';

  return [
    { title: 'Read the first notice', state: 'done' },
    ...(state === 'failed'
      ? [{ title: 'The agent did not write the answers', state: 'waiting' } as const]
      : [
          { title: 'Write the answers', state: readWritingState(state) },
          { title: 'Look for promises that no fact proves', state: readCheckingState(state) },
        ]),
    openPromises.length === 0
      ? { title: 'You approved every answer', state: 'done' }
      : {
          title: `Waiting for you: ${formatCount(openPromises.length, 'answer')}`,
          state: isFinished ? 'active' : 'waiting',
        },
  ];
}

export function readReviewSteps(
  { fileNews, promises, readiness }: Bid,
  { rules }: BuyerChange,
): AgentStep[] {
  const openCount = readiness.openPromises.length;

  return [
    { title: 'Read the buyer’s message', state: 'done' },
    { title: `Found ${formatCount(rules.length, 'changed rule')}`, state: 'done' },
    { title: `Checked ${formatCount(promises.length, 'promise')}`, state: 'done' },
    openCount === 0
      ? { title: 'You approved every new answer', state: 'done' }
      : { title: `Waiting for you: ${formatCount(openCount, 'answer')}`, state: 'active' },
    ...(fileNews ? [readFileStep(fileNews)] : []),
  ];
}

function readFileStep({ check }: NonNullable<Bid['fileNews']>): AgentStep {
  return check
    ? { title: 'You read the new buyer file', state: 'done' }
    : { title: 'Waiting for you: a new buyer file', state: 'active' };
}

export function readWritingSteps({ state }: Job): AgentStep[] {
  return [
    { title: 'Read the rule and our facts', state: state === 'waiting' ? 'active' : 'done' },
    { title: 'Write the sentence', state: readWritingState(state) },
    { title: 'Look for promises that no fact proves', state: readCheckingState(state) },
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

function readCheckingState(state: Job['state']): AgentStep['state'] {
  switch (state) {
    case 'waiting':
    case 'writing':
      return 'waiting';
    case 'checking':
      return 'active';
    case 'done':
    case 'failed':
      return 'done';
  }
}
