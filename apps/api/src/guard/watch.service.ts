import { Injectable, Logger } from '@nestjs/common';
import { AiService } from '../ai/ai.service.js';
import { Database } from '../db/database.js';
import { FindTender } from '../tenders/find-tender.js';
import { readNotice, readReleases, type Release } from '../tenders/notice-reader.js';
import {
  insertNotice,
  listTenderIds,
  readLatestTender,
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
    return report;
  }

  private async readNewReleases(tenderId: string, releases: readonly Release[]): Promise<number> {
    const { notice: known } = await this.database.asSystem((tx) => readLatestTender(tx, tenderId));
    const newReleases = releases.filter(({ publishedAt }) => publishedAt > known.publishedAt);
    for (const release of newReleases) {
      await this.readRelease(tenderId, release);
    }
    return newReleases.length;
  }

  private async readRelease(tenderId: string, release: Release): Promise<void> {
    const latest = await this.database.asSystem((tx) => readLatestTender(tx, tenderId));
    const notice = { ...readNotice(release), tenderId };
    const rules = currentRules(latest.ruleVersions);
    const input = toChangeInput(rules, latest.notice, notice);

    if (input.changedSections.length === 0) {
      await this.database.asSystem((tx) => insertNotice(tx, notice, []));
      return;
    }
    const reading = await this.ai.ask('guard', readChange, input);
    if (reading.kind !== 'answered') {
      throw new Error(`The change ${notice.id} was not read: ${reading.kind}`);
    }
    const changedRules = toRuleVersions(reading.answer, rules, notice);
    await this.database.asSystem((tx) => insertNotice(tx, notice, changedRules));
  }
}
