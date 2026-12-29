import type { Bid } from '@tender/contract';
import { formatAnswer, formatMove, formatValue, shortenTitle } from '@tender/text';
import type { NewStep } from '../shifts/shifts.queries.js';
import type { HelperQuestionRow, NewQuestion } from './helpers.queries.js';
import { toQuestion } from './to-question.js';

export function describeAnswer(bid: Bid, question: HelperQuestionRow): NewStep {
  const { gaveUpAt, helper, isAgreed, offer, title, value } = question;
  const who = helper === 'team' ? 'Our team' : 'The buyer';
  const used = isAgreed ? value : offer;
  return {
    agent: 'rescuer',
    bidId: bid.id,
    words: `${who} ${gaveUpAt ? 'did not answer' : 'answered'}: ${shortenTitle(bid.title)}`,
    detail: [
      formatAnswer(toQuestion(question)),
      ...(used ? [`I use it now. ${title}: ${formatValue(used)}.`] : []),
    ].join('\n'),
  };
}

export function describeNextWay(bid: Bid, asked: readonly NewQuestion[]): NewStep {
  const bidId = bid.id;
  const tender = shortenTitle(bid.title);
  const [best] = bid.rescue?.plans ?? [];
  if (asked.length > 0) {
    return {
      agent: 'rescuer',
      bidId,
      words: `I asked our team by myself: ${tender}`,
      detail: `${asked.map(({ title, value }) => `${title}: ${formatValue(value)}?`).join(' ')} With a yes, no promise is broken anymore.`,
    };
  }
  if (bid.rescue === null) {
    return {
      agent: 'guard',
      bidId,
      words: `No promise is broken anymore: ${tender}`,
      detail: 'I checked all of them again.',
    };
  }
  return best
    ? {
        agent: 'rescuer',
        bidId,
        words: `I found the next way: ${tender}`,
        detail: `${best.moves.map(formatMove).join('. ')}. I need your yes for it.`,
      }
    : {
        agent: 'rescuer',
        bidId,
        words: `No way works anymore: ${tender}`,
        detail: 'I think we should stop this bid.',
      };
}
