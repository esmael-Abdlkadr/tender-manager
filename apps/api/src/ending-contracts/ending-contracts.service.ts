import { Inject, Injectable, Logger } from '@nestjs/common';
import type { Goal, GreetingChoice } from '@tender/contract';
import { writeBuyerGreeting } from '@tender/text';
import { AiService } from '../ai/ai.service.js';
import { Database } from '../db/database.js';
import { insertGreetingEmail } from '../emails/emails.queries.js';
import { EmailsService } from '../emails/emails.service.js';
import { chooseTenders, toChoiceInput } from '../scout/choose-tenders.js';
import type { FoundTenderRow } from '../scout/found-tender.js';
import { listOpenTenders, readGoal } from '../scout/scout.queries.js';
import type { VisitorId } from '../visitors/visitor-id.js';
import { lockVisitor } from '../visitors/visitors.queries.js';
import { ContractsFinder } from '../winners/contracts-finder.js';
import { DayMemory } from '../winners/day-memory.js';
import { hasAllWords } from '../winners/past-winners.js';
import { addYears, readToday } from '../winners/period.js';
import { toSearchWords } from '../winners/search-words.js';
import {
  type EndingContractRow,
  insertEndingContracts,
  listEndingContracts,
  moveContracts,
  type SavedContract,
} from './ending-contracts.queries.js';
import { type EndingContractFound, isSameWork, pickEnding } from './pick-ending.js';
import { workWords } from './work-words.js';

type Situation = {
  goal: Goal;
  known: readonly SavedContract[];
  openTenders: readonly FoundTenderRow[];
};

export type PostedContract = { contract: SavedContract; tender: FoundTenderRow };

const yearsBack = 6;
const contractsPerSearch = 300;
const mostJudged = 12;

@Injectable()
export class EndingContractsService {
  private readonly logger = new Logger(EndingContractsService.name);
  private readonly memory = new DayMemory<EndingContractFound[]>();

  constructor(
    private readonly database: Database,
    private readonly ai: AiService,
    private readonly emails: EmailsService,
    @Inject(ContractsFinder)
    private readonly contractsFinder: Pick<ContractsFinder, 'findAwarded'>,
  ) {}

  async offerNew(
    visitorId: VisitorId,
    most: number,
    askedWords = '',
  ): Promise<EndingContractRow[] | null> {
    const { goal, known, openTenders } = await this.readSituation(visitorId);
    const waiting = known.filter(
      ({ state, title }) => state === 'offered' && hasAllWords(title, askedWords),
    );
    const missing = most - waiting.length;
    if (missing <= 0) {
      return [];
    }
    const searches = await this.chooseSearches(visitorId, goal, askedWords);
    const found = searches && (await this.searchAll(searches, goal.maximumPounds));
    if (!found) {
      return null;
    }
    const knownIds = new Set(known.map(({ noticeId }) => noticeId));
    const candidates = found
      .filter(({ noticeId }) => !knownIds.has(noticeId))
      .filter((contract) => !openTenders.some((tender) => isSameWork(contract, tender)))
      .toSorted((left, right) => right.pounds - left.pounds)
      .slice(0, mostJudged);
    const ours = await this.keepOurWork(visitorId, goal, candidates);
    return (
      ours &&
      this.database.asVisitor(visitorId, (tx) =>
        insertEndingContracts(tx, visitorId, ours.slice(0, missing)),
      )
    );
  }

  list(visitorId: VisitorId): Promise<SavedContract[]> {
    return this.database.asVisitor(visitorId, (tx) => listEndingContracts(tx, visitorId));
  }

  notePosted(visitorId: VisitorId): Promise<PostedContract[]> {
    return this.database.asVisitor(visitorId, async (tx) => {
      const known = await listEndingContracts(tx, visitorId);
      const openTenders = await listOpenTenders(tx);
      const posted = known
        .filter(({ state }) => state === 'offered' || state === 'watched')
        .flatMap((contract): PostedContract[] => {
          const tender = openTenders.find((open) => isSameWork(contract, open));
          return tender ? [{ contract, tender }] : [];
        });
      const ids = posted.map(({ contract }) => contract.id);
      await moveContracts(tx, visitorId, ids, ['offered', 'watched'], 'posted');
      return posted;
    });
  }

  async greet(visitorId: VisitorId, { accepted, refused }: GreetingChoice): Promise<boolean> {
    const count = await this.database.asVisitor(visitorId, async (tx) => {
      await lockVisitor(tx, visitorId);
      const stopped = await moveContracts(tx, visitorId, refused, ['offered'], 'refused');
      const greeted = await moveContracts(tx, visitorId, accepted, ['offered'], 'watched');
      for (const { endsAt, id, title } of greeted) {
        const text = writeBuyerGreeting({ title, endsAt: endsAt.toISOString() });
        await insertGreetingEmail(tx, visitorId, id, text);
      }
      return stopped.length + greeted.length;
    });
    this.emails.sendWaiting(visitorId);
    return count > 0;
  }

  private readSituation(visitorId: VisitorId): Promise<Situation> {
    return this.database.asVisitor(visitorId, async (tx) => ({
      goal: await readGoal(tx, visitorId),
      known: await listEndingContracts(tx, visitorId),
      openTenders: await listOpenTenders(tx),
    }));
  }

  private async chooseSearches(
    visitorId: VisitorId,
    { about }: Goal,
    askedWords: string,
  ): Promise<string[] | null> {
    if (askedWords) {
      return [askedWords];
    }
    const reading = await this.ai.ask(visitorId, workWords, { company: about });
    return reading.kind === 'answered' ? reading.answer.words.map(toSearchWords) : null;
  }

  private async searchAll(
    searches: readonly string[],
    maximumPounds: number,
  ): Promise<EndingContractFound[] | null> {
    const results = await Promise.all(
      searches.map((words) =>
        this.memory
          .read(`${maximumPounds} ${words}`, () => this.search(words, maximumPounds))
          .catch((error: unknown) => {
            this.logger.warn(`Ending contracts were not read: ${String(error)}`);
            return null;
          }),
      ),
    );
    const found = results.filter((result) => result !== null).flat();
    return results.every((result) => result === null)
      ? null
      : [...new Map(found.map((contract) => [contract.noticeId, contract])).values()];
  }

  private async search(words: string, maximumPounds: number): Promise<EndingContractFound[]> {
    const { contracts } = await this.contractsFinder.findAwarded({
      keyword: `"${words}"`,
      since: addYears(readToday(), -yearsBack),
      maximumPounds,
      size: contractsPerSearch,
    });
    return pickEnding(words, contracts, new Date());
  }

  private async keepOurWork(
    visitorId: VisitorId,
    { about }: Goal,
    candidates: readonly EndingContractFound[],
  ): Promise<EndingContractFound[] | null> {
    if (candidates.length === 0) {
      return [];
    }
    const input = toChoiceInput(
      about,
      candidates.map(({ noticeId, ...contract }) => ({ ...contract, id: noticeId })),
    );
    const reading = await this.ai.ask(visitorId, chooseTenders, input);
    if (reading.kind !== 'answered') {
      return null;
    }
    const ours = new Set(
      reading.answer.choices.flatMap(({ isOurWork, tenderId }) => (isOurWork ? [tenderId] : [])),
    );
    return candidates.filter(({ noticeId }) => ours.has(noticeId));
  }
}
