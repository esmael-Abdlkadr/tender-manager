import type { EmailText } from './alert.js';
import { formatCount, formatDate } from './format.js';

export type WeakBidText = {
  tender: string;
  gaps: readonly { promise: string; reason: string }[];
};

type ProofRequestText = { bids: readonly WeakBidText[]; answerUrl: string };

export function formatGapCount(bids: readonly WeakBidText[]): string {
  const answers = formatCount(bids.flatMap(({ gaps }) => gaps).length, 'answer');
  const [first] = bids;
  return first && bids.length === 1
    ? `${answers} in “${first.tender}”`
    : `${answers} in ${formatCount(bids.length, 'bid')}`;
}

export function writeProofRequest(request: ProofRequestText): EmailText {
  return {
    subject: `I need a proof for ${formatGapCount(request.bids)}`,
    body: ['Hello,', 'Our bids are weak here, because I have no proof:', ...askFor(request)].join(
      '\n\n',
    ),
  };
}

export function writeProofReminder(request: ProofRequestText & { askedAt: string }): EmailText {
  return {
    subject: `I still need a proof for ${formatGapCount(request.bids)}`,
    body: [
      'Hello,',
      `I asked you on ${formatDate(request.askedAt)}. I still have no proof here:`,
      ...askFor(request),
    ].join('\n\n'),
  };
}

function askFor({ answerUrl, bids }: ProofRequestText): string[] {
  return [
    ...bids.map(({ gaps, tender }) =>
      [tender, ...gaps.map(({ promise, reason }) => `- ${promise}: ${reason}`)].join('\n'),
    ),
    `One true sentence for each is enough: ${answerUrl}`,
    'Tender Manager',
  ];
}
