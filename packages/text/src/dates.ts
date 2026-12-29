export type DateText = {
  id: string;
  kind: 'questions' | 'offer' | 'start';
  tender: string;
  at: string;
};

export function formatBidDate({ kind, tender }: Pick<DateText, 'kind' | 'tender'>): string {
  return `${formatDateKind(kind)}: ${tender}`;
}

export function formatDateKind(kind: DateText['kind']): string {
  switch (kind) {
    case 'questions':
      return 'Last day for questions';
    case 'offer':
      return 'Send the offer';
    case 'start':
      return 'The contract starts';
  }
}
