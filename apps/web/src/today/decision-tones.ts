import type { Decision } from '@tender/engine';
import type { VerdictTone } from '../ui/verdict';

export const decisionTones: Record<Decision, VerdictTone> = {
  bid: 'good',
  bidIf: 'good',
  readFile: 'open',
  notRead: 'open',
  doNotBid: 'bad',
};
