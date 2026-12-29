import { Inject, Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import {
  isQuestion,
  type Morning,
  type MorningDecision,
  type Shift,
  type ShiftState,
} from '@tender/contract';
import {
  formatCount,
  formatGapCount,
  formatMove,
  shortenTitle,
  writeMorningReport,
} from '@tender/text';
import { listBidTenders, readBid } from '../bids/bids.queries.js';
import { CalendarService } from '../calendar/calendar.service.js';
import { ENVIRONMENT, type Environment } from '../config/environment.js';
import { Database } from '../db/database.js';
import { insertReportEmail } from '../emails/emails.queries.js';
import { EmailsService } from '../emails/emails.service.js';
import { listEndingContracts } from '../ending-contracts/ending-contracts.queries.js';
import { decideGreetings, listWatched } from '../ending-contracts/to-shown.js';
import { findProofRequest } from '../helpers/proofs.queries.js';
import type { VisitorId } from '../visitors/visitor-id.js';
import { findUnusedProofs } from '../writer/proof-answers.js';
import { readDecisions, summarizeBid } from './decisions.js';
import { OrderPlannerService } from '../orders/order-planner.service.js';
import { CarryOutService } from './carry-out.service.js';
import { type AddStep, NightWorkService } from './night-work.service.js';
import {
  answerPlan,
  closeShift,
  findLastShift,
  findOpenPlan,
  insertStep,
  listNightVisitors,
  openShift,
  type OpenPlan,
  savePlan,
  saveWorksAlone,
  worksAlone,
} from './shifts.queries.js';

type ShiftEnd = Exclude<ShiftState, 'working'>;

const changesDuringWork = new Set<MorningDecision['kind']>([
  'plan',
  'approve',
  'clash',
  'greet',
  'proof',
]);

@Injectable()
export class ShiftsService implements OnModuleDestroy {
  private readonly logger = new Logger(ShiftsService.name);
  private readonly running = new Set<Promise<void>>();
  private isClosing = false;

  constructor(
    private readonly database: Database,
    private readonly nightWork: NightWorkService,
    private readonly planner: OrderPlannerService,
    private readonly carryOut: CarryOutService,
    private readonly emails: EmailsService,
    private readonly calendar: CalendarService,
    @Inject(ENVIRONMENT) private readonly environment: Environment,
  ) {}

  async onModuleDestroy(): Promise<void> {
    this.isClosing = true;
    await Promise.all(this.running);
  }

  async start(visitorId: VisitorId): Promise<void> {
    const shiftId = await this.database.asVisitor(visitorId, (tx) => openShift(tx, visitorId));
    if (shiftId) {
      this.runInBackground(this.workAlone(visitorId, shiftId));
    }
  }

  async takeOrder(visitorId: VisitorId, order: string): Promise<boolean> {
    const shiftId = await this.database.asVisitor(visitorId, (tx) =>
      openShift(tx, visitorId, order),
    );
    if (shiftId) {
      this.runInBackground(this.planOrder(visitorId, shiftId, order));
    }
    return shiftId !== null;
  }

  async answerPlan(visitorId: VisitorId, planId: string, isAccepted: boolean): Promise<boolean> {
    const work = await this.database.asVisitor(visitorId, async (tx) => {
      const plan = await findOpenPlan(tx, visitorId);
      if (plan?.id !== planId) {
        return null;
      }
      const shiftId = isAccepted ? await openShift(tx, visitorId, plan.order) : null;
      const isAnswered = isAccepted === (shiftId !== null);
      if (!isAnswered || !(await answerPlan(tx, visitorId, planId, isAccepted))) {
        return null;
      }
      return { plan, shiftId };
    });
    if (work?.shiftId) {
      this.runInBackground(this.followPlan(visitorId, work.shiftId, work.plan));
    }
    return work !== null;
  }

  async workTonight(): Promise<number> {
    const visitorIds = await this.database.asSystem(listNightVisitors);
    for (const visitorId of visitorIds) {
      const shiftId = await this.database.asVisitor(visitorId, (tx) => openShift(tx, visitorId));
      if (shiftId) {
        await this.workAlone(visitorId, shiftId);
      }
    }
    return visitorIds.length;
  }

  changeWork(visitorId: VisitorId, isOn: boolean): Promise<void> {
    return this.database.asVisitor(visitorId, (tx) => saveWorksAlone(tx, visitorId, isOn));
  }

  async read(visitorId: VisitorId): Promise<Morning> {
    const dates = await this.calendar.listDates(visitorId);
    return this.database.asVisitor(visitorId, async (tx) => {
      const bids = [];
      for (const { bidId } of await listBidTenders(tx, visitorId)) {
        bids.push((await readBid(tx, visitorId, bidId)) ?? []);
      }
      const saved = bids.flat();
      const shift = toShift(await findLastShift(tx, visitorId));
      const plan = await findOpenPlan(tx, visitorId);
      const endingContracts = await listEndingContracts(tx, visitorId);
      const greetings = decideGreetings(endingContracts);
      const others = readDecisions(saved, await findProofRequest(tx, visitorId), new Date());
      const decisions = [
        ...toPlanDecision(plan),
        ...(shift?.order ? [...greetings, ...others] : [...others, ...greetings]),
      ];
      return {
        worksAlone: await worksAlone(tx, visitorId),
        shift,
        decisions:
          shift?.state === 'working'
            ? decisions.filter(({ kind }) => !changesDuringWork.has(kind))
            : decisions,
        bids: saved.map(summarizeBid),
        watchedContracts: listWatched(endingContracts),
        dates,
        hasCalendar: this.calendar.isConnected,
        isWriting: saved.some((bid) => !bid.stoppedAt && findUnusedProofs(bid).length > 0),
      };
    });
  }

  private runInBackground(shift: Promise<void>): void {
    const work = shift.finally(() => this.running.delete(work));
    this.running.add(work);
  }

  private workAlone(visitorId: VisitorId, shiftId: string): Promise<void> {
    let steps = 0;
    return this.run(visitorId, shiftId, async (addStep) => {
      const decisions = await this.nightWork.run(visitorId, (step) => {
        steps += 1;
        return addStep(step);
      });
      const report = writeMorningReport({
        steps,
        decisions: decisions.filter((decision) => !isQuestion(decision)).map(describeNeed),
        questions: decisions.filter(isQuestion).map(describeNeed),
        todayUrl: new URL('/today', this.environment.APP_URL).href,
      });
      await this.database.asVisitor(visitorId, (tx) => insertReportEmail(tx, visitorId, report));
      this.emails.sendWaiting(visitorId);
      return 'done';
    });
  }

  private planOrder(visitorId: VisitorId, shiftId: string, order: string): Promise<void> {
    return this.run(visitorId, shiftId, async (addStep) => {
      const plan = await this.planner.plan(visitorId, order, addStep);
      if (!plan) {
        await addStep({
          agent: 'planner',
          words: 'I could not finish the plan',
          detail: 'The AI did not answer now. Nothing changed.',
        });
        return 'stopped';
      }
      const count = plan.actions.length;
      await addStep({
        agent: 'planner',
        words: count > 0 ? `My plan is ready: ${formatCount(count, 'step')}` : 'I have the answer',
        detail: count > 0 ? 'I do nothing before your yes.' : null,
      });
      await this.database.asVisitor(visitorId, (tx) => savePlan(tx, visitorId, shiftId, plan));
      return 'done';
    });
  }

  private followPlan(visitorId: VisitorId, shiftId: string, { actions }: OpenPlan): Promise<void> {
    return this.run(visitorId, shiftId, async (addStep) => {
      const answer = await this.carryOut.run(visitorId, actions, addStep);
      await this.database.asVisitor(visitorId, (tx) =>
        savePlan(tx, visitorId, shiftId, { answer, actions: [] }),
      );
      return 'done';
    });
  }

  private async run(
    visitorId: VisitorId,
    shiftId: string,
    work: (addStep: AddStep) => Promise<ShiftEnd>,
  ): Promise<void> {
    try {
      const end = await work(async (step) => {
        if (this.isClosing) {
          throw new Error('The server is closing');
        }
        await this.database.asVisitor(visitorId, (tx) => insertStep(tx, visitorId, shiftId, step));
      });
      await this.database.asVisitor(visitorId, (tx) => closeShift(tx, visitorId, shiftId, end));
    } catch (error) {
      this.logger.error('The work stopped', error instanceof Error ? error.stack : '');
      await this.database.asVisitor(visitorId, (tx) =>
        closeShift(tx, visitorId, shiftId, 'stopped'),
      );
    }
  }
}

function toPlanDecision(plan: OpenPlan | null): MorningDecision[] {
  return plan
    ? [
        {
          kind: 'plan',
          shiftId: plan.id,
          order: plan.order,
          answer: plan.answer,
          actions: [...plan.actions],
        },
      ]
    : [];
}

function toShift(saved: Awaited<ReturnType<typeof findLastShift>>): Shift | null {
  return (
    saved && {
      id: saved.id,
      state: saved.state,
      order: saved.order,
      answer: saved.answer,
      startedAt: saved.startedAt.toISOString(),
      touchedAt: saved.touchedAt.toISOString(),
      steps: saved.steps.map(({ agent, at, bidId, detail, id, words }) => ({
        id,
        agent,
        words,
        detail,
        bidId,
        at: at.toISOString(),
      })),
    }
  );
}

function describeNeed(decision: MorningDecision): string {
  switch (decision.kind) {
    case 'plan':
      return `Your order “${decision.order}”: my plan has ${formatCount(decision.actions.length, 'step')}.`;
    case 'answer':
      return `${shortenTitle(decision.tender)}: did they say yes to “${decision.question.title}”?`;
    case 'rescue':
      return `${shortenTitle(decision.tender)}: ${decision.plans[0]?.moves.map(formatMove).join('. ') ?? ''}`;
    case 'stop':
      return `${shortenTitle(decision.tender)}: stop this bid, no way works.`;
    case 'clash':
      return `${shortenTitle(decision.first.tender)} and ${shortenTitle(decision.second.tender)} start too close to each other.`;
    case 'greet':
      return `Say hello to ${formatCount(decision.contracts.length, 'buyer')}. Their contracts for our kind of work end soon.`;
    case 'proof':
      return decision.request
        ? `Our team still looks for a proof for ${formatGapCount(decision.bids)}.`
        : `Give me a proof for ${formatGapCount(decision.bids)}, or let me ask our team.`;
    case 'approve':
      return `Put ${formatCount(decision.bids.flatMap(({ approvals }) => approvals).length, 'ready sentence')} in ${formatCount(decision.bids.length, 'bid')}.`;
  }
}
