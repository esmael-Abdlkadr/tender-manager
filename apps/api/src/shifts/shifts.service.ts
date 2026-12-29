import { Inject, Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import { isQuestion, type Morning, type MorningDecision, type Shift } from '@tender/contract';
import { formatCount, formatMove, shortenTitle, writeMorningReport } from '@tender/text';
import { listBidTenders, readBid } from '../bids/bids.queries.js';
import { CalendarService } from '../calendar/calendar.service.js';
import { ENVIRONMENT, type Environment } from '../config/environment.js';
import { Database } from '../db/database.js';
import { insertReportEmail } from '../emails/emails.queries.js';
import { EmailsService } from '../emails/emails.service.js';
import type { VisitorId } from '../visitors/visitor-id.js';
import { readDecisions, summarizeBid } from './decisions.js';
import { NightWorkService } from './night-work.service.js';
import {
  closeShift,
  findLastShift,
  insertStep,
  listNightVisitors,
  openShift,
  saveWorksAlone,
  worksAlone,
} from './shifts.queries.js';

const changesDuringWork = new Set<MorningDecision['kind']>(['approve', 'clash', 'proof']);

@Injectable()
export class ShiftsService implements OnModuleDestroy {
  private readonly logger = new Logger(ShiftsService.name);
  private readonly running = new Set<Promise<void>>();
  private isClosing = false;

  constructor(
    private readonly database: Database,
    private readonly nightWork: NightWorkService,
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
      const work = this.run(visitorId, shiftId).finally(() => this.running.delete(work));
      this.running.add(work);
    }
  }

  async workTonight(): Promise<number> {
    const visitorIds = await this.database.asSystem(listNightVisitors);
    for (const visitorId of visitorIds) {
      const shiftId = await this.database.asVisitor(visitorId, (tx) => openShift(tx, visitorId));
      if (shiftId) {
        await this.run(visitorId, shiftId);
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
      const decisions = readDecisions(saved, new Date());
      return {
        worksAlone: await worksAlone(tx, visitorId),
        shift,
        decisions:
          shift?.state === 'working'
            ? decisions.filter(({ kind }) => !changesDuringWork.has(kind))
            : decisions,
        bids: saved.map(summarizeBid),
        dates,
        hasCalendar: this.calendar.isConnected,
      };
    });
  }

  private async run(visitorId: VisitorId, shiftId: string): Promise<void> {
    let steps = 0;
    try {
      const decisions = await this.nightWork.run(visitorId, async (step) => {
        if (this.isClosing) {
          throw new Error('The server is closing');
        }
        steps += 1;
        await this.database.asVisitor(visitorId, (tx) => insertStep(tx, visitorId, shiftId, step));
      });
      const report = writeMorningReport({
        steps,
        decisions: decisions.filter((decision) => !isQuestion(decision)).map(describeNeed),
        questions: decisions.filter(isQuestion).map(describeNeed),
        todayUrl: new URL('/today', this.environment.APP_URL).href,
      });
      await this.database.asVisitor(visitorId, async (tx) => {
        await closeShift(tx, visitorId, shiftId, 'done');
        await insertReportEmail(tx, visitorId, report);
      });
      this.emails.sendWaiting(visitorId);
    } catch (error) {
      this.logger.error('The night work stopped', error instanceof Error ? error.stack : '');
      await this.database.asVisitor(visitorId, (tx) =>
        closeShift(tx, visitorId, shiftId, 'stopped'),
      );
    }
  }
}

function toShift(saved: Awaited<ReturnType<typeof findLastShift>>): Shift | null {
  return (
    saved && {
      id: saved.id,
      state: saved.state,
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
    case 'answer':
      return `${shortenTitle(decision.tender)}: did they say yes to “${decision.question.title}”?`;
    case 'rescue':
      return `${shortenTitle(decision.tender)}: ${decision.plans[0]?.moves.map(formatMove).join('. ') ?? ''}`;
    case 'stop':
      return `${shortenTitle(decision.tender)}: stop this bid, no way works.`;
    case 'clash':
      return `${shortenTitle(decision.first.tender)} and ${shortenTitle(decision.second.tender)} start too close to each other.`;
    case 'proof':
      return `${shortenTitle(decision.tender)}: give me a proof for ${formatCount(decision.gaps.length, 'answer')}.`;
    case 'approve':
      return `Put ${formatCount(decision.bids.flatMap(({ approvals }) => approvals).length, 'ready sentence')} in ${formatCount(decision.bids.length, 'bid')}.`;
  }
}
