import type { Value } from '@tender/engine';
import type { EmailText } from './alert.js';
import { formatValue } from './format-value.js';

export type MoveText =
  | { kind: 'change'; by: 'us' | 'team' | 'buyer'; title: string; before: Value; after: Value }
  | { kind: 'otherWay'; words: string };

type ChangeRequest = {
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

export function writeTeamRequest(request: ChangeRequest): EmailText {
  const { answerUrl, before, tender, title, value } = request;
  return {
    subject: `Can we do this? ${title}: ${formatValue(value)}`,
    body: [
      'Hello,',
      `Our bid for “${tender}” only works with one change.`,
      `${title}: ${before ? `${formatValue(before)} → ` : ''}${formatValue(value)}`,
      `Is this possible? Say yes or no with one click: ${answerUrl}`,
      'Tender Manager',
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
      `You can answer with one click: ${answerUrl}`,
      'Thank you.',
    ].join('\n\n'),
  };
}
