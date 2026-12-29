import type { Value } from '@tender/engine';
import type { EmailText } from './alert.js';
import { formatDate } from './format.js';
import { formatValue } from './format-value.js';

export type MoveText =
  | { kind: 'change'; by: 'us' | 'team' | 'buyer'; title: string; before: Value; after: Value }
  | { kind: 'otherWay'; words: string };

export type AnswerText = {
  helper: 'team' | 'buyer';
  title: string;
  value: Value;
  isAgreed: boolean | null;
  answer: string | null;
  hasNoAnswer: boolean;
};

export type ChangeRequest = {
  tender: string;
  noticeId: string;
  title: string;
  before: Value | null;
  value: Value;
  answerUrl: string;
};

export function formatMove(move: MoveText): string {
  if (move.kind === 'otherWay') {
    return `Use the other way that the buyer accepts: “${move.words}”`;
  }
  const change = `“${move.title}” from ${formatValue(move.before)} to ${formatValue(move.after)}`;
  switch (move.by) {
    case 'us':
      return `Change ${change}`;
    case 'team':
      return `Ask the team to change ${change}`;
    case 'buyer':
      return `Ask the buyer to change ${change}`;
  }
}

export function formatAnswer(question: AnswerText): string {
  const { answer, hasNoAnswer, helper, isAgreed, title, value } = question;
  const who = helper === 'team' ? 'Our team' : 'The buyer';
  const asked = `“${title}: ${formatValue(value)}”`;
  if (hasNoAnswer) {
    return `${who} did not answer my question ${asked}.`;
  }
  return answer
    ? `${who} wrote: “${answer}”`
    : `${who} said ${isAgreed ? 'yes' : 'no'} to ${asked}.`;
}

export function writeTeamRequest(request: ChangeRequest & { because: string | null }): EmailText {
  const { because, tender, title, value } = request;
  return {
    subject: `Can we do this? ${title}: ${formatValue(value)}`,
    body: [
      'Hello,',
      ...(because ? [because] : []),
      `Our bid for “${tender}” only works with one change.`,
      ...askTeam(request),
    ].join('\n\n'),
  };
}

export function writeTeamReminder(request: ChangeRequest & { askedAt: string }): EmailText {
  const { askedAt, tender, title, value } = request;
  return {
    subject: `I still need your answer. ${title}: ${formatValue(value)}`,
    body: [
      'Hello,',
      `I asked you on ${formatDate(askedAt)}, and I have no answer yet. Our bid for “${tender}” waits for it.`,
      ...askTeam(request),
    ].join('\n\n'),
  };
}

export function writeBuyerRequest(request: ChangeRequest): EmailText {
  const { answerUrl, before, noticeId, tender, title, value } = request;
  return {
    subject: `Question about ${tender}, notice ${noticeId}`,
    body: [
      'Hello,',
      `We are preparing our bid for “${tender}” (notice ${noticeId}).`,
      `${title} in your notice: ${before ? formatValue(before) : 'not given'}.`,
      `Is ${formatValue(value)} also possible for you?`,
      `You can say yes or no, or write what is possible for you: ${answerUrl}`,
      'Thank you.',
    ].join('\n\n'),
  };
}

function askTeam({ answerUrl, before, title, value }: ChangeRequest): string[] {
  return [
    `${title}: ${before ? `${formatValue(before)} → ` : ''}${formatValue(value)}`,
    `Is this possible? Say yes or no, or write what is possible: ${answerUrl}`,
    'Tender Manager',
  ];
}
