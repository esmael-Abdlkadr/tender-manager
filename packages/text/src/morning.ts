import type { EmailText } from './alert.js';
import { formatCount } from './format.js';

type MorningReport = {
  steps: number;
  decisions: readonly string[];
  questions: readonly string[];
  todayUrl: string;
};

export function writeMorningReport(report: MorningReport): EmailText {
  const { decisions, questions, steps, todayUrl } = report;
  return {
    subject: `Good morning. ${describeNeeds(report)}`,
    body: [
      'Good morning,',
      `I did ${formatCount(steps, 'thing')} while you were away. Nothing went to a buyer.`,
      ...listLines('I need your yes for this:', decisions),
      ...listLines('I need an answer from you:', questions),
      `Open the page: ${todayUrl}`,
      'Tender Manager',
    ].join('\n\n'),
  };
}

export function describeNeeds({
  decisions,
  questions,
}: {
  decisions: readonly unknown[];
  questions: readonly unknown[];
}): string {
  if (decisions.length > 0) {
    return `I need your yes for ${formatCount(decisions.length, 'thing')}`;
  }
  return questions.length > 0
    ? `I have ${formatCount(questions.length, 'question')} for you`
    : 'Everything is done';
}

function listLines(title: string, lines: readonly string[]): string[] {
  return lines.length > 0 ? [[title, ...lines.map((line) => `- ${line}`)].join('\n')] : [];
}
