import type { EmailText } from './alert.js';
import { formatDateTime } from './format.js';

type BuyerQuestion = { tender: string; noticeId: string; closesAt: string; fileNews: string };

export function writeBuyerQuestion(question: BuyerQuestion): EmailText {
  const { closesAt, fileNews, noticeId, tender } = question;
  return {
    subject: `Question about ${tender}, notice ${noticeId}`,
    body: [
      'Hello,',
      `We are preparing our bid for “${tender}” (notice ${noticeId}). You wrote:`,
      `“${fileNews}”`,
      [
        'Can you please tell us:',
        '1. Where can we get the new version of the file?',
        '2. Does it change anything that the notice does not show?',
        `3. Is the last day to send our bid still ${formatDateTime(closesAt)}?`,
      ].join('\n'),
      'Thank you.',
    ].join('\n\n'),
  };
}
