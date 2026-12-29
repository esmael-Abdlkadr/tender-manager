import { Injectable } from '@nestjs/common';
import { money } from '@tender/engine';
import { formatDate, formatValue, shortenTitle } from '@tender/text';
import { AiService } from '../ai/ai.service.js';
import { listBidTenders, readOpenBids } from '../bids/bids.queries.js';
import { listFacts } from '../company/company.queries.js';
import { Database } from '../db/database.js';
import { EndingContractsService } from '../ending-contracts/ending-contracts.service.js';
import { listOpenTenders, readGoal } from '../scout/scout.queries.js';
import { listEarlierOrders, type NewStep, type OrderPlan } from '../shifts/shifts.queries.js';
import type { VisitorId } from '../visitors/visitor-id.js';
import { describePastWinners } from '../winners/past-winners.js';
import { readLastYear, toPeriod } from '../winners/period.js';
import { toSearchWords } from '../winners/search-words.js';
import { WinnersService } from '../winners/winners.service.js';
import { findMoveProblems, readChanges, toOrderActions } from './check-move.js';
import { describeEnding } from './describe-ending.js';
import {
  type Desk,
  describeBid,
  describeBids,
  describeBreaks,
  describeChanges,
  type FactChange,
  findBid,
  listChangeable,
  withFacts,
} from './desk.js';
import { FindWorkService } from './find-work.service.js';
import {
  type Finding,
  type Look,
  type LookResult,
  type Move,
  type MoveInput,
  nextMove,
} from './next-move.js';

type Situation = Pick<MoveInput, 'earlier'> & { desk: Desk };

const mostLooks = 6;
const mostTries = 2;
const mostEndingContracts = 5;

const writtenDate = /\b\d{4}-\d{2}-\d{2}\b/g;
const longNumber = /\b\d{5,}\b/g;

@Injectable()
export class OrderPlannerService {
  constructor(
    private readonly database: Database,
    private readonly ai: AiService,
    private readonly winners: WinnersService,
    private readonly work: FindWorkService,
    private readonly endingContracts: EndingContractsService,
  ) {}

  async plan(
    visitorId: VisitorId,
    order: string,
    addStep: (step: NewStep) => Promise<void>,
  ): Promise<OrderPlan | null> {
    const { desk, earlier } = await this.readSituation(visitorId);
    const looks: LookResult[] = [];
    let tried: FactChange[] = [];

    for (let looksLeft = mostLooks; looksLeft >= 0; looksLeft -= 1) {
      const input: MoveInput = {
        today: formatDate(new Date().toISOString()),
        lastYear: readLastYear(),
        company: desk.goal.about,
        highestPrice: formatValue(money(desk.goal.maximumPounds)),
        facts: listChangeable(desk).map(({ id: factId, title, value }) => ({
          factId,
          title,
          value: formatValue(value),
        })),
        bids: describeBids(desk),
        openTenders: desk.tenders.length + desk.taken.length,
        earlier,
        order,
        looks,
        looksLeft,
      };
      const move = await this.chooseMove(visitorId, input, desk, tried);
      if (!move) {
        return null;
      }
      if (move.tool === 'answer') {
        return { answer: tidy(move.words), actions: toOrderActions(move, desk) };
      }
      tried = move.tool === 'tryFacts' ? readChanges(desk, move.facts) : tried;
      const { result, step } = await this.look(visitorId, move, desk, tried);
      await addStep(step);
      looks.push({ move, result });
    }
    return null;
  }

  private async chooseMove(
    visitorId: VisitorId,
    input: MoveInput,
    desk: Desk,
    tried: readonly FactChange[],
  ): Promise<Move | null> {
    const task = {
      ...nextMove,
      findProblems: ({ move }: { move: Move }) => findMoveProblems(move, input, desk, tried),
    };
    for (let tries = 0; tries < mostTries; tries += 1) {
      const reply = await this.ai.askPrivately(visitorId, task, input);
      if (reply.kind === 'answered') {
        return reply.answer.move;
      }
    }
    return null;
  }

  private readSituation(visitorId: VisitorId): Promise<Situation> {
    return this.database.asVisitor(visitorId, async (tx) => {
      const facts = await listFacts(tx, visitorId);
      const bids = await readOpenBids(tx, visitorId);
      const known = await listBidTenders(tx, visitorId);
      const knownIds = new Set(known.map(({ tenderId }) => tenderId));
      const openBids = new Set(bids.map(({ tender }) => tender.id));
      const open = await listOpenTenders(tx);
      const tenders = open.filter(({ id }) => !knownIds.has(id));
      const taken = open.filter(({ id }) => openBids.has(id));
      return {
        desk: { facts, bids, tenders, taken, goal: await readGoal(tx, visitorId) },
        earlier: await listEarlierOrders(tx, visitorId),
      };
    });
  }

  private async look(
    visitorId: VisitorId,
    look: Look,
    desk: Desk,
    tried: readonly FactChange[],
  ): Promise<Finding> {
    const changed = withFacts(desk, tried);
    switch (look.tool) {
      case 'tryFacts': {
        const result = describeBreaks(desk, changed);
        return {
          step: {
            agent: 'guard',
            words: `What if ${describeChanges(desk, tried)}?`,
            detail: result,
          },
          result: [result, ...describeBids(changed, tried)],
        };
      }
      case 'searchTenders':
        return this.work.search(visitorId, changed, look);
      case 'findWinners': {
        const winners = await this.winners.find(look.words, toPeriod(look.since, look.until));
        const result = winners ? describePastWinners(winners) : ['The public site did not answer.'];
        return {
          step: {
            agent: 'researcher',
            words: `Who won jobs like “${look.words}” before?`,
            detail: result.join('\n'),
          },
          result,
        };
      }
      case 'findEnding': {
        const words = toSearchWords(look.words);
        const offered = await this.endingContracts.offerNew(visitorId, mostEndingContracts, words);
        const known = await this.endingContracts.list(visitorId);
        return describeEnding(words, known, offered !== null);
      }
      case 'readBid': {
        const saved = findBid(changed, look.bid);
        return {
          step: {
            agent: 'guard',
            bidId: saved?.id ?? null,
            words: `I read our bid again: ${shortenTitle(saved?.tender.title ?? '')}`,
          },
          result: saved ? describeBid(saved) : [],
        };
      }
    }
  }
}

function tidy(words: string): string {
  return words
    .replaceAll(writtenDate, (day) => formatDate(day))
    .replaceAll(longNumber, (digits) => Number(digits).toLocaleString('en-GB'));
}
