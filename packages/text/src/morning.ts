import type { EmailText } from './alert.js';
import { formatCount } from './format.js';

type MorningReport = {
  steps: number;
  needs: readonly string[];
  todayUrl: string;
};

export function writeMorningReport({ needs, steps, todayUrl }: MorningReport): EmailText {
  return {
    subject:
      needs.length === 0
        ? 'Good morning. Everything is done'
        : `Good morning. I need your yes for ${formatCount(needs.length, 'thing')}`,
    body: [
      'Good morning,',
      `I did ${formatCount(steps, 'thing')} while you were away. Nothing went to a buyer.`,
      needs.length === 0
        ? 'You do not need to do anything now.'
        : ['I need your yes for this:', ...needs.map((need) => `- ${need}`)].join('\n'),
      `Open the page: ${todayUrl}`,
      'Tender Manager',
    ].join('\n\n'),
  };
}
