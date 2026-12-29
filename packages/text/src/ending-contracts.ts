import type { Value } from '@tender/engine';
import type { EmailText } from './alert.js';
import { formatDate } from './format.js';
import { formatValue } from './format-value.js';
import { shortenTitle } from './plain-text.js';

type ContractText = {
  title: string;
  buyer: string;
  holder: string;
  price: Value;
  endsAt: string;
};

export function formatEndingContract({ buyer, endsAt, holder, price, title }: ContractText) {
  return `${buyer}: ${shortenTitle(title)}. It ends on ${formatDate(endsAt)}. ${shortenTitle(holder)} has it now for ${formatValue(price)}.`;
}

export function writeBuyerGreeting(contract: Pick<ContractText, 'title' | 'endsAt'>): EmailText {
  const { endsAt, title } = contract;
  return {
    subject: `Your contract “${title}” ends on ${formatDate(endsAt)}`,
    body: [
      'Hello,',
      `We saw in the public data that your contract “${title}” ends on ${formatDate(endsAt)}. We do this kind of work, and we want to be ready if you need a new contract.`,
      [
        'Can you please tell us:',
        '1. Do you plan a new contract after this date?',
        '2. When do you want to post the tender?',
        '3. Do you talk with suppliers before that, and can we join?',
      ].join('\n'),
      'Thank you.',
    ].join('\n\n'),
  };
}
