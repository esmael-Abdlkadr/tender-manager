import { Injectable } from '@nestjs/common';
import { formatCount, shortenTitle } from '@tender/text';
import { AiService } from '../ai/ai.service.js';
import { chooseTenders, toChoiceInput } from '../scout/choose-tenders.js';
import type { VisitorId } from '../visitors/visitor-id.js';
import { type Desk, describeTender } from './desk.js';
import type { Finding, Look } from './next-move.js';
import { type NamedTender, searchTenders } from './search-tenders.js';

type Search = Extract<Look, { tool: 'searchTenders' }>;
type RefusedTender = NamedTender & { reason: string };

const mostShown = 8;

@Injectable()
export class FindWorkService {
  constructor(private readonly ai: AiService) {}

  async search(visitorId: VisitorId, desk: Desk, search: Search): Promise<Finding> {
    const matches = searchTenders(desk.tenders, search);
    const taken = searchTenders(desk.taken, search).slice(0, mostShown);
    const reasons = await this.findReasonsForNo(visitorId, desk, matches);
    const refused: RefusedTender[] = matches.flatMap((match) => {
      const reason = reasons.get(match.found.id);
      return reason === undefined ? [] : [{ ...match, reason }];
    });
    const ours = matches.filter(({ found }) => !reasons.has(found.id)).slice(0, mostShown);

    return {
      step: {
        agent: 'finder',
        words: `I searched ${formatCount(desk.tenders.length + desk.taken.length, 'open tender')}`,
        detail: describeForPerson(ours, taken, refused),
      },
      result: [
        ...ours.map(({ found, name }) => `${name}: ${describeTender(desk, found)}`),
        ...(ours.length === 0 ? ['Nothing new fits.'] : []),
        ...taken.map(
          ({ found }) => `We already have a bid for this: ${describeTender(desk, found)}`,
        ),
        ...refused
          .slice(0, mostShown)
          .map(({ found, reason }) => `Not our work: ${found.title}. ${reason}`),
      ],
    };
  }

  private async findReasonsForNo(
    visitorId: VisitorId,
    { goal }: Desk,
    matches: readonly NamedTender[],
  ): Promise<Map<string, string>> {
    if (matches.length === 0) {
      return new Map();
    }
    const input = toChoiceInput(
      goal.about,
      matches.map(({ found }) => found),
    );
    const reading = await this.ai.ask(visitorId, chooseTenders, input);
    const choices = reading.kind === 'answered' ? reading.answer.choices : [];
    return new Map(
      choices.flatMap(({ isOurWork, reason, tenderId }) => (isOurWork ? [] : [[tenderId, reason]])),
    );
  }
}

function describeForPerson(
  ours: readonly NamedTender[],
  taken: readonly NamedTender[],
  refused: readonly RefusedTender[],
): string {
  const lines = [
    ...listTitles(`${ours.length} can fit:`, ours),
    ...listTitles('We already have a bid:', taken),
    ...(refused.length === 0
      ? []
      : [
          `I said no to ${refused.length}:`,
          ...refused.map(({ found, reason }) => `${shortenTitle(found.title)}: ${reason}`),
        ]),
  ];
  return lines.length === 0 ? 'Nothing fits.' : lines.join('\n');
}

function listTitles(heading: string, tenders: readonly NamedTender[]): string[] {
  return tenders.length === 0
    ? []
    : [heading, ...tenders.map(({ found }) => shortenTitle(found.title))];
}
