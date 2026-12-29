import { Injectable } from '@nestjs/common';
import { money } from '@tender/engine';
import { formatCount, formatDate, formatValue, shortenTitle } from '@tender/text';
import { AiService } from '../ai/ai.service.js';
import { listBidTenders, readOpenBids } from '../bids/bids.queries.js';
import { listFacts } from '../company/company.queries.js';
import { Database } from '../db/database.js';
import { listOpenTenders, readGoal } from '../scout/scout.queries.js';
import { listEarlierOrders, type NewStep, type OrderPlan } from '../shifts/shifts.queries.js';
import type { VisitorId } from '../visitors/visitor-id.js';
import { describePastWinners } from '../winners/past-winners.js';
import { WinnersService } from '../winners/winners.service.js';
import { findMoveProblems, readChanges, toOrderActions } from './check-move.js';
import {
  type Desk,
  describeBid,
  describeBids,
  describeBreaks,
  describeChanges,
  describeTender,
  type FactChange,
  findBid,
  listChangeable,
  withFacts,
} from './desk.js';
import { type Look, type LookResult, type Move, type MoveInput, nextMove } from './next-move.js';
import { searchTenders } from './search-tenders.js';

type Finding = { step: NewStep; result: readonly string[] };
type Situation = Pick<MoveInput, 'earlier'> & { desk: Desk };

const mostLooks = 6;
const mostTries = 2;

const writtenDate = /\b\d{4}-\d{2}-\d{2}\b/g;
const longNumber = /\b\d{5,}\b/g;

@Injectable()
export class OrderPlannerService {
  constructor(
    private readonly database: Database,
    private readonly ai: AiService,
    private readonly winners: WinnersService,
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
        company: desk.goal.about,
        highestPrice: formatValue(money(desk.goal.maximumPounds)),
        facts: listChangeable(desk).map(({ id: factId, title, value }) => ({
          factId,
          title,
          value: formatValue(value),
        })),
        bids: describeBids(desk),
        openTenders: desk.tenders.length,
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
      const { result, step } = await this.look(move, desk, tried);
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
      const tenders = (await listOpenTenders(tx)).filter(({ id }) => !knownIds.has(id));
      return {
        desk: { facts, bids, tenders, goal: await readGoal(tx, visitorId) },
        earlier: await listEarlierOrders(tx, visitorId),
      };
    });
  }

  private async look(look: Look, desk: Desk, tried: readonly FactChange[]): Promise<Finding> {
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
      case 'searchTenders': {
        const found = searchTenders(changed, look);
        const titles = found.map(({ found: { title } }) => shortenTitle(title));
        return {
          step: {
            agent: 'finder',
            words: `I searched ${formatCount(desk.tenders.length, 'open tender')}`,
            detail:
              titles.length === 0
                ? 'Nothing fits.'
                : [`${titles.length} can fit:`, ...titles].join('\n'),
          },
          result:
            found.length === 0
              ? ['Nothing fits. Try other words, or an empty list.']
              : found.map(({ found: tender, name }) => describeTender(changed, name, tender)),
        };
      }
      case 'findWinners': {
        const winners = await this.winners.find(look.words);
        const result = winners
          ? describePastWinners(winners)
          : ['I found fewer than 3 similar contracts, or the site did not answer.'];
        return {
          step: {
            agent: 'researcher',
            words: `Who won jobs like “${look.words}” before?`,
            detail: result.join('\n'),
          },
          result,
        };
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
