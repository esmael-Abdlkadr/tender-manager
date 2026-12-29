import { formatCount, formatEndingContract } from '@tender/text';
import type { SavedContract } from '../ending-contracts/ending-contracts.queries.js';
import type { EndingOffer } from '../ending-contracts/ending-contracts.service.js';
import { toEndingContract } from '../ending-contracts/to-shown.js';
import { hasAllWords } from '../winners/past-winners.js';
import type { Finding } from './next-move.js';

const mostShown = 8;

const states: Readonly<Record<SavedContract['state'], string>> = {
  offered: 'We did not write to this buyer yet.',
  refused: 'The person does not want to write to this buyer.',
  watched: 'We wrote to this buyer.',
  posted: 'The new tender is open now.',
};

export function describeEnding(
  words: string,
  known: readonly SavedContract[],
  offer: EndingOffer,
): Finding {
  const shown = known.filter(({ title }) => hasAllWords(title, words)).slice(0, mostShown);
  const lines = shown.map((contract) => formatEndingContract(toEndingContract(contract)));
  const isUnknown = shown.length === 0 && offer.kind === 'noAnswer';
  const notes = offer.kind === 'looked' ? offer.notes : [describeNoAnswer(offer.from, isUnknown)];
  const nothing = isUnknown ? [] : ['I found no such contract that fits us.'];
  return {
    step: {
      agent: 'researcher',
      words: words
        ? `Which contracts for “${words}” end soon?`
        : 'Which contracts for our kind of work end soon?',
      detail: [
        ...(shown.length === 0
          ? nothing
          : [`${formatCount(shown.length, 'contract')} in the next 12 months:`]),
        ...lines,
        ...notes,
      ].join('\n'),
    },
    result: [
      ...shown.map((contract, index) => `${lines[index]} ${states[contract.state]}`),
      ...(shown.length === 0 ? nothing : []),
      ...notes,
      ...(shown.some(({ state }) => state === 'offered')
        ? [
            'The page shows a card for the buyers that we did not write to. There the person can say yes to a short email. This is not an action in your answer.',
          ]
        : []),
    ],
  };
}

function describeNoAnswer(from: 'site' | 'ai', isUnknown: boolean): string {
  const who = from === 'site' ? 'The public site' : 'The AI';
  return isUnknown
    ? `${who} did not answer. So nobody knows now if there are such contracts. The person can ask again later.`
    : `${who} did not answer, so this list can miss some.`;
}
