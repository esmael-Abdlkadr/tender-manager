import { Inject, Injectable, Logger } from '@nestjs/common';
import { type AlertCause, writeNoticeAlert } from '@tender/text';
import { AiService } from '../ai/ai.service.js';
import { ENVIRONMENT, type Environment } from '../config/environment.js';
import { Database, type Transaction } from '../db/database.js';
import { insertGuardEmail } from '../emails/emails.queries.js';
import { EmailsService } from '../emails/emails.service.js';
import { FindTender } from '../tenders/find-tender.js';
import { noticeUrl, readNotice, readReleases, type Release } from '../tenders/notice-reader.js';
import {
  insertNotice,
  listTenderIds,
  type NoticeRow,
  readLatestTender,
  type RuleVersionRow,
  type SavedRule,
  saveTenderCheck,
} from '../tenders/tenders.queries.js';
import { currentRules, toChangeInput, toRuleVersions } from './changed-rules.js';
import { readChange } from './read-change.js';

export type WatchReport = { checkedTenders: number; newNotices: number; failures: number };

@Injectable()
export class WatchService {
  private readonly logger = new Logger(WatchService.name);

  constructor(
    private readonly database: Database,
    private readonly findTender: FindTender,
    private readonly ai: AiService,
    private readonly emails: EmailsService,
    @Inject(ENVIRONMENT) private readonly environment: Environment,
  ) {}

  async checkTenders(): Promise<WatchReport> {
    const report: WatchReport = { checkedTenders: 0, newNotices: 0, failures: 0 };
    for (const tenderId of await this.database.asSystem(listTenderIds)) {
      try {
        const releases = readReleases(await this.findTender.readRecord(tenderId));
        await this.database.asSystem((tx) => saveTenderCheck(tx, tenderId, releases));
        report.checkedTenders += 1;
        report.newNotices += await this.readNewReleases(tenderId, releases);
      } catch (error) {
        report.failures += 1;
        this.logger.warn(`Tender ${tenderId}: ${String(error)}`);
      }
    }
    this.emails.sendWaiting('guard');
    return report;
  }

  private async readNewReleases(tenderId: string, releases: readonly Release[]): Promise<number> {
    const { notice: known } = await this.database.asSystem((tx) => readLatestTender(tx, tenderId));
    const newReleases = releases.filter(({ publishedAt }) => publishedAt > known.publishedAt);
    for (const release of newReleases) {
      try {
        await this.readRelease(tenderId, release);
      } catch (error) {
        await this.database.asSystem((tx) => this.saveAlert(tx, tenderId, release, null));
        throw error;
      }
    }
    return newReleases.length;
  }

  private async readRelease(tenderId: string, release: Release): Promise<void> {
    const latest = await this.database.asSystem((tx) => readLatestTender(tx, tenderId));
    const notice = { ...readNotice(release), tenderId };
    const rules = currentRules(latest.ruleVersions);
    const input = toChangeInput(rules, latest.notice, notice);

    if (input.changedSections.length === 0) {
      await this.saveNotice(release, notice, [], rules);
      return;
    }
    const reading = await this.ai.ask('guard', readChange, input);
    if (reading.kind !== 'answered') {
      throw new Error(`The change ${notice.id} was not read: ${reading.kind}`);
    }
    const changedRules = toRuleVersions(reading.answer, rules, notice);
    await this.saveNotice(release, notice, changedRules, rules);
  }

  private saveNotice(
    release: Release,
    notice: NoticeRow,
    changedRules: readonly RuleVersionRow[],
    oldRules: readonly SavedRule[],
  ): Promise<void> {
    const causes = changedRules.map(({ ruleId, title, value }) => ({
      title,
      before: oldRules.find((rule) => rule.ruleId === ruleId)?.value ?? null,
      value,
    }));
    return this.database.asSystem(async (tx) => {
      await insertNotice(tx, notice, changedRules);
      await this.saveAlert(tx, notice.tenderId, release, causes);
    });
  }

  private async saveAlert(
    tx: Transaction,
    tenderId: string,
    { id, publishedAt }: Release,
    causes: readonly AlertCause[] | null,
  ): Promise<void> {
    const { tender } = await readLatestTender(tx, tenderId);
    const alert = writeNoticeAlert({
      tender: `${tender.title}, ${tender.buyer}`,
      publishedAt: publishedAt.toISOString(),
      causes,
      noticeUrl: noticeUrl(id),
      bidUrl: new URL('/bid', this.environment.APP_URL).href,
    });
    await insertGuardEmail(tx, `${id}-${causes ? 'read' : 'unread'}`, alert);
  }
}
