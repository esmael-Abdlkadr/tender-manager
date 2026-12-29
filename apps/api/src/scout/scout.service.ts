import { Inject, Injectable, Logger } from '@nestjs/common';
import type { Goal, Scout } from '@tender/contract';
import { demoFacts, demoGoal, demoTender } from '@tender/demo';
import { dayInLondon } from '@tender/engine';
import { writeScoutAlert } from '@tender/text';
import { AiService } from '../ai/ai.service.js';
import { listBidTenders } from '../bids/bids.queries.js';
import { listFacts } from '../company/company.queries.js';
import { ENVIRONMENT, type Environment } from '../config/environment.js';
import { Database } from '../db/database.js';
import { insertGuardEmail } from '../emails/emails.queries.js';
import { EmailsService } from '../emails/emails.service.js';
import { FindTender } from '../tenders/find-tender.js';
import type { VisitorId } from '../visitors/visitor-id.js';
import { type FoundTenderRow, readScoutNews } from './found-tender.js';
import { fitsGoal, type Judgement, judgeTender, judgeTenders } from './judge-tender.js';
import { readRules, toRulesInput } from './read-rules.js';
import {
  countReadTry,
  findLastRun,
  insertRun,
  listOpenTenders,
  listUnannouncedTenders,
  listUnreadTenders,
  markAnnounced,
  readGoal,
  saveGoal,
  saveRules,
  saveScoutNews,
} from './scout.queries.js';

export type ScoutReport = { foundTenders: number; readTenders: number; scoutFailures: number };

export type ScoutWork = {
  goal: Goal;
  openCount: number;
  tenders: { found: FoundTenderRow; judged: Judgement }[];
};

const hour = 3_600_000;
const longestWindow = 6 * hour;
const overlap = hour;
const tendersPerRun = 10;

@Injectable()
export class ScoutService {
  private readonly logger = new Logger(ScoutService.name);

  constructor(
    private readonly database: Database,
    private readonly findTender: FindTender,
    private readonly ai: AiService,
    private readonly emails: EmailsService,
    @Inject(ENVIRONMENT) private readonly environment: Environment,
  ) {}

  async findTenders(): Promise<ScoutReport> {
    const report: ScoutReport = { foundTenders: 0, readTenders: 0, scoutFailures: 0 };
    try {
      report.foundTenders = await this.saveNewTenders();
    } catch (error) {
      report.scoutFailures += 1;
      this.logger.warn(`New tenders were not read: ${String(error)}`);
    }
    report.readTenders = await this.readNewRules();
    await this.announceTenders();
    return report;
  }

  read(visitorId: VisitorId): Promise<Scout> {
    return this.database.asVisitor(visitorId, async (tx) => {
      const goal = await readGoal(tx, visitorId);
      const facts = await listFacts(tx, visitorId);
      const openTenders = await listOpenTenders(tx);
      const lastRun = await findLastRun(tx);
      const bids = await listBidTenders(tx, visitorId);
      const bidIds = new Map(bids.map(({ bidId, tenderId }) => [tenderId, bidId]));
      const tenders = openTenders.filter((tender) => fitsGoal(tender, goal));

      return {
        goal,
        lastRun: lastRun && {
          at: lastRun.finishedAt.toISOString(),
          readNotices: lastRun.readNotices,
        },
        tenders: judgeTenders(tenders, facts, demoTender.id).map((tender) => ({
          ...tender,
          bidId: bidIds.get(tender.id) ?? null,
        })),
        otherTenders: openTenders.length - tenders.length,
      };
    });
  }

  listWork(visitorId: VisitorId): Promise<ScoutWork> {
    return this.database.asVisitor(visitorId, async (tx) => {
      const goal = await readGoal(tx, visitorId);
      const facts = await listFacts(tx, visitorId);
      const openTenders = await listOpenTenders(tx);
      const fitting = openTenders.filter((tender) => fitsGoal(tender, goal));
      return {
        goal,
        openCount: openTenders.length,
        tenders: fitting.map((found) => ({ found, judged: judgeTender(found, facts, false) })),
      };
    });
  }

  changeGoal(visitorId: VisitorId, goal: Goal): Promise<void> {
    return this.database.asVisitor(visitorId, (tx) => saveGoal(tx, visitorId, goal));
  }

  private async saveNewTenders(): Promise<number> {
    const now = Date.now();
    const lastRun = await this.database.asSystem(findLastRun);
    const from = lastRun?.readUntil.getTime() ?? now - longestWindow;
    const readUntil = new Date(Math.min(from + longestWindow, now));

    const releases = await this.findTender.readReleases(new Date(from - overlap), readUntil);
    const news = releases.flatMap((release) => readScoutNews(release) ?? []).toReversed();
    await this.database.asSystem(async (tx) => {
      await saveScoutNews(tx, news);
      await insertRun(tx, { readUntil, readNotices: releases.length });
    });
    return news.filter(({ kind }) => kind === 'found').length;
  }

  private async readNewRules(): Promise<number> {
    const unread = await this.database.asSystem((tx) => listUnreadTenders(tx, tendersPerRun));
    let readTenders = 0;
    for (const tender of unread) {
      const result = await this.readTenderRules(tender);
      if (result === 'stop') {
        break;
      }
      readTenders += result === 'read' ? 1 : 0;
    }
    return readTenders;
  }

  private async readTenderRules(tender: FoundTenderRow): Promise<'read' | 'skipped' | 'stop'> {
    const reading = await this.ai.ask('scout', readRules, toRulesInput(demoFacts, tender.sections));
    switch (reading.kind) {
      case 'answered':
        await this.database.asSystem((tx) => saveRules(tx, tender, reading.answer.rules));
        return 'read';
      case 'noAnswer':
        await this.database.asSystem((tx) => countReadTry(tx, tender));
        return 'skipped';
      case 'busy':
      case 'limitReached':
      case 'notConnected':
        return 'stop';
    }
  }

  private async announceTenders(): Promise<void> {
    await this.database.asSystem(async (tx) => {
      const newTenders = await listUnannouncedTenders(tx);
      const fitting = newTenders.filter((tender) => fitsGoal(tender, demoGoal));
      if (fitting.length === 0) {
        return;
      }
      const alert = writeScoutAlert({
        tenders: judgeTenders(fitting, demoFacts, demoTender.id).map(toAlertTender),
        todayUrl: new URL('/tenders', this.environment.APP_URL).href,
      });
      const today = dayInLondon(new Date().toISOString());
      if (await insertGuardEmail(tx, `scout-${today}`, alert)) {
        await markAnnounced(
          tx,
          newTenders.map(({ id }) => id),
        );
      }
    });
    this.emails.sendWaiting('guard');
  }
}

function toAlertTender({ rules, ...tender }: Judgement) {
  const openRules = rules.filter(({ result }) => result !== 'met');
  return {
    ...tender,
    reasons: openRules.map(({ advice, requirement, title }) =>
      [requirement ?? `${title}:`, advice].filter(Boolean).join(' '),
    ),
  };
}
