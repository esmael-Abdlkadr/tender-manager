import type { Bid } from '@tender/contract';
import { formatAnswer, formatMove, formatValue, shortenTitle } from '@tender/text';
import type { NewStep } from '../shifts/shifts.queries.js';
import type { HelperQuestionRow, NewQuestion } from './helpers.queries.js';
import { toQuestion } from './to-question.js';

type Outcome = Pick<NewStep, 'agent' | 'words'> & { detail: string | null; news: string };

export type AnswerStory = { steps: NewStep[]; news: string };

export function tellAnswer(
  bid: Bid,
  question: HelperQuestionRow,
  asked: readonly NewQuestion[],
): AnswerStory {
  const { gaveUpAt, helper, isAgreed, offer, title, value } = question;
  const bidId = bid.id;
  const tender = shortenTitle(bid.title);
  const who = helper === 'team' ? 'Our team' : 'The buyer';
  const used = isAgreed ? value : offer;
  const answer = formatAnswer(toQuestion(question));
  const { agent, detail, news, words } = describeOutcome(bid, asked);
  return {
    steps: [
      {
        agent: 'rescuer',
        bidId,
        words: `${who} ${gaveUpAt ? 'did not answer' : 'answered'}: ${tender}`,
        detail: [
          answer,
          ...(used ? [`I work with it now. ${title}: ${formatValue(used)}.`] : []),
        ].join('\n'),
      },
      { agent, bidId, words: `${words}: ${tender}`, detail },
    ],
    news: `${answer} ${news}`,
  };
}

function describeOutcome(bid: Bid, asked: readonly NewQuestion[]): Outcome {
  const tender = `“${shortenTitle(bid.title)}”`;
  const [best] = bid.rescue?.plans ?? [];
  if (bid.questions.some(({ isAgreed }) => isAgreed === null)) {
    return {
      agent: 'rescuer',
      words: 'I still wait for another answer',
      detail: null,
      news: `I still wait for another answer about ${tender}.`,
    };
  }
  if (asked.length > 0) {
    const wishes = asked.map(({ title, value }) => `${title}: ${formatValue(value)}.`).join(' ');
    const values = asked.map(({ value }) => formatValue(value)).join(' and ');
    return {
      agent: 'rescuer',
      words: 'I asked our team by myself',
      detail: `${wishes} With a yes, no promise is broken anymore.`,
      news: `So I asked our team if ${values} is possible for them.`,
    };
  }
  if (bid.rescue === null) {
    return {
      agent: 'guard',
      words: 'No promise is broken anymore',
      detail: 'I checked all of them again.',
      news: `No promise is broken anymore in ${tender}.`,
    };
  }
  return best
    ? {
        agent: 'rescuer',
        words: 'I found the next way',
        detail: `${best.moves.map(formatMove).join('. ')}. I need your yes for it.`,
        news: `I found the next way for ${tender}, and I need your yes for it.`,
      }
    : {
        agent: 'rescuer',
        words: 'No way works anymore',
        detail: 'I think we should stop this bid.',
        news: `No way works anymore for ${tender}. I think we should stop it.`,
      };
}
