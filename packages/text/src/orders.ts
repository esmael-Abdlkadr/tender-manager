import type { Value } from '@tender/engine';
import { formatDate } from './format.js';
import { formatValue } from './format-value.js';
import { shortenTitle } from './plain-text.js';
import { formatMove, type MoveText } from './rescue.js';

export type ActionText =
  | { kind: 'changeFact'; title: string; before: Value; after: Value }
  | { kind: 'saveBid'; tender: string; moves: readonly MoveText[] }
  | { kind: 'changePrice'; tender: string; before: Value; after: Value }
  | { kind: 'stopBid'; tender: string }
  | { kind: 'remember'; rule: string }
  | { kind: 'changeBudget'; before: Value; after: Value }
  | { kind: 'startBid'; tender: string; buyer: string; closesAt: string };

export function formatAll(count: number): string {
  if (count === 1) {
    return 'it';
  }
  return count === 2 ? 'both' : `all ${count}`;
}

export function formatAction(action: ActionText): { title: string; detail: string } {
  switch (action.kind) {
    case 'changeFact':
      return {
        title: `Change “${action.title}”`,
        detail: `From ${formatValue(action.before)} to ${formatValue(action.after)}`,
      };
    case 'saveBid':
      return {
        title: `Save the bid: ${shortenTitle(action.tender)}`,
        detail: action.moves.map(formatMove).join('. '),
      };
    case 'changePrice':
      return {
        title: `Change our price: ${shortenTitle(action.tender)}`,
        detail: `From ${formatValue(action.before)} to ${formatValue(action.after)}`,
      };
    case 'stopBid':
      return { title: `Stop the bid: ${shortenTitle(action.tender)}`, detail: 'We do not send it' };
    case 'remember':
      return { title: 'Remember it for every night', detail: action.rule };
    case 'changeBudget':
      return {
        title: `Look only at tenders up to ${formatValue(action.after)}`,
        detail: `Before, it was ${formatValue(action.before)}`,
      };
    case 'startBid':
      return {
        title: `Start a bid: ${shortenTitle(action.tender)}`,
        detail: `${action.buyer}. It closes on ${formatDate(action.closesAt)}`,
      };
  }
}
