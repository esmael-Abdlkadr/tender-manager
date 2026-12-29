import { Injectable, Logger } from '@nestjs/common';
import { type Goal, goalSchema, type OrderAction, type ShiftAgent } from '@tender/contract';
import { formatAction, formatAll, formatCount } from '@tender/text';
import { BidStarterService } from '../bids/bid-starter.service.js';
import { readOpenBids } from '../bids/bids.queries.js';
import { BidsService } from '../bids/bids.service.js';
import { CompanyService } from '../company/company.service.js';
import { Database } from '../db/database.js';
import { HelpersService } from '../helpers/helpers.service.js';
import { listOpenTenders, readGoal, saveGoal } from '../scout/scout.queries.js';
import { withRule } from '../scout/with-rule.js';
import type { VisitorId } from '../visitors/visitor-id.js';
import { type AddStep, NightWorkService } from './night-work.service.js';

type ActionResult = { isDone: boolean; bidId: string | null };

const inOrder: readonly OrderAction['kind'][] = [
  'remember',
  'changeBudget',
  'changeFact',
  'changePrice',
  'saveBid',
  'stopBid',
  'startBid',
];

const agents: Readonly<Record<OrderAction['kind'], ShiftAgent>> = {
  remember: 'planner',
  changeBudget: 'finder',
  changeFact: 'guard',
  changePrice: 'writer',
  saveBid: 'rescuer',
  stopBid: 'guard',
  startBid: 'finder',
};

@Injectable()
export class CarryOutService {
  private readonly logger = new Logger(CarryOutService.name);

  constructor(
    private readonly database: Database,
    private readonly bids: BidsService,
    private readonly starter: BidStarterService,
    private readonly company: CompanyService,
    private readonly helpers: HelpersService,
    private readonly nightWork: NightWorkService,
  ) {}

  async run(
    visitorId: VisitorId,
    actions: readonly OrderAction[],
    addStep: AddStep,
  ): Promise<string> {
    const planned = actions.toSorted(
      (left, right) => inOrder.indexOf(left.kind) - inOrder.indexOf(right.kind),
    );
    const touched = new Set<string>();
    let done = 0;
    for (const action of planned) {
      const { bidId, isDone } = await this.carryOut(visitorId, action);
      const { detail, title } = formatAction(action);
      done += isDone ? 1 : 0;
      await addStep({
        agent: agents[action.kind],
        bidId,
        words: isDone ? `Done: ${title}` : `Not done: ${title}`,
        detail: isDone ? detail : 'Something changed after you said yes. Tell me again.',
      });
      if (isDone && bidId) {
        touched.add(bidId);
      }
      if (isDone && action.kind === 'changeFact') {
        for (const openId of await this.listOpenBidIds(visitorId)) {
          touched.add(openId);
        }
      }
    }
    const open = await this.listOpenBidIds(visitorId);
    await this.nightWork.finish(
      visitorId,
      addStep,
      open.filter((bidId) => touched.has(bidId)),
    );
    return done === planned.length
      ? `Done. I did ${formatAll(done)}${touched.size > 0 ? ' and checked the bids again' : ''}.`
      : `I did ${done} of ${formatCount(planned.length, 'step')}. Something changed before I could do the rest.`;
  }

  private async carryOut(visitorId: VisitorId, action: OrderAction): Promise<ActionResult> {
    try {
      return await this.act(visitorId, action);
    } catch (error) {
      this.logger.warn(`The step ${action.kind} failed: ${String(error)}`);
      return { isDone: false, bidId: null };
    }
  }

  private async act(visitorId: VisitorId, action: OrderAction): Promise<ActionResult> {
    switch (action.kind) {
      case 'changeFact': {
        const isDone = await this.company.replaceFact(visitorId, action);
        return { isDone, bidId: null };
      }
      case 'changePrice': {
        const result = await this.helpers.changePrice(visitorId, action);
        return { isDone: result === 'saved', bidId: action.bidId };
      }
      case 'saveBid': {
        const result = await this.helpers.usePlan(visitorId, action.bidId, action.planId);
        return { isDone: result === 'saved', bidId: action.bidId };
      }
      case 'stopBid': {
        const result = await this.bids.stop(visitorId, action.bidId);
        return { isDone: result === 'saved', bidId: action.bidId };
      }
      case 'remember':
        return this.changeGoal(visitorId, (goal) => withRule(goal, action.rule));
      case 'changeBudget': {
        const { after } = action;
        return after.kind === 'money'
          ? this.changeGoal(visitorId, (goal) => ({ ...goal, maximumPounds: after.pence / 100 }))
          : { isDone: false, bidId: null };
      }
      case 'startBid': {
        const openTenders = await this.database.asVisitor(visitorId, listOpenTenders);
        const found = openTenders.find(({ id }) => id === action.tenderId);
        const result = found && (await this.starter.start(visitorId, found));
        return result?.kind === 'started'
          ? { isDone: true, bidId: result.bidId }
          : { isDone: false, bidId: null };
      }
    }
  }

  private changeGoal(visitorId: VisitorId, change: (goal: Goal) => Goal): Promise<ActionResult> {
    return this.database.asVisitor(visitorId, async (tx) => {
      const changed = goalSchema.safeParse(change(await readGoal(tx, visitorId)));
      if (changed.success) {
        await saveGoal(tx, visitorId, changed.data);
      }
      return { isDone: changed.success, bidId: null };
    });
  }

  private async listOpenBidIds(visitorId: VisitorId): Promise<string[]> {
    const open = await this.database.asVisitor(visitorId, (tx) => readOpenBids(tx, visitorId));
    return open.map(({ id }) => id);
  }
}
