import { Injectable } from '@nestjs/common';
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
import { ContractSearchesService } from '../winners/contract-searches.service.js';
import { hasAllWords } from '../winners/past-winners.js';
import { addYears, readToday } from '../winners/period.js';
import { describeReadTime, findOldest } from '../winners/read-time.js';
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

type FoundContracts = { contracts: EndingContractFound[]; notes: string[] };

export type EndingOffer =
  | { kind: 'looked'; offered: EndingContractRow[]; notes: readonly string[] }
  | { kind: 'noAnswer'; from: 'site' | 'ai' };

export type PostedContract = { contract: SavedContract; tender: FoundTenderRow };

const yearsBack = 6;
const mostJudged = 12;

@Injectable()
export class EndingContractsService {
  constructor(
    private readonly database: Database,
    private readonly ai: AiService,
    private readonly emails: EmailsService,
    private readonly contractSearches: ContractSearchesService,
  ) {}

  async offerNew(visitorId: VisitorId, most: number, askedWords = ''): Promise<EndingOffer> {
    const { goal, known, openTenders } = await this.readSituation(visitorId);
    const waiting = known.filter(
      ({ state, title }) => state === 'offered' && hasAllWords(title, askedWords),
    );
    const missing = most - waiting.length;
    if (missing <= 0) {
      return { kind: 'looked', offered: [], notes: [] };
    }
    const searches = await this.chooseSearches(visitorId, goal, askedWords);
    if (!searches) {
      return { kind: 'noAnswer', from: 'ai' };
    }
    const found = await this.searchAll(searches, goal.maximumPounds);
    if (!found) {
      return { kind: 'noAnswer', from: 'site' };
    }
    const knownIds = new Set(known.map(({ noticeId }) => noticeId));
    const candidates = found.contracts
      .filter(({ noticeId }) => !knownIds.has(noticeId))
      .filter((contract) => !openTenders.some((tender) => isSameWork(contract, tender)))
      .toSorted((left, right) => right.pounds - left.pounds)
      .slice(0, mostJudged);
    const ours = await this.keepOurWork(visitorId, goal, candidates);
    if (!ours) {
      return { kind: 'noAnswer', from: 'ai' };
    }
    const offered = await this.database.asVisitor(visitorId, (tx) =>
      insertEndingContracts(tx, visitorId, ours.slice(0, missing)),
    );
    return { kind: 'looked', offered, notes: found.notes };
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
  ): Promise<FoundContracts | null> {
    const since = addYears(readToday(), -yearsBack);
    const answers = await Promise.all(
      searches.map(async (words) => {
        const search = { keyword: `"${words}"`, since, maximumPounds };
        return { words, read: await this.contractSearches.find(search) };
      }),
    );
    const results = answers.flatMap(({ read, words }) => (read ? [{ ...read, words }] : []));
    if (results.length === 0) {
      return null;
    }
    const found = results.flatMap(({ contracts, words }) =>
      pickEnding(words, contracts, new Date()),
    );
    const missed = answers.filter(({ read }) => !read).map(({ words }) => `“${words}”`);
    return {
      contracts: [...new Map(found.map((contract) => [contract.noticeId, contract])).values()],
      notes: [
        ...describeReadTime(findOldest(results.map(({ readAt }) => readAt))),
        ...(missed.length > 0
          ? [`The public site did not answer for ${missed.join(', ')}, so this list can miss some.`]
          : []),
      ],
    };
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
