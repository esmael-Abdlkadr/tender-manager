import { randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import type {
  ApprovalRequest,
  Bid,
  FileCheck,
  FirstAnswer,
  PromiseApprovalRequest,
  QuestionToBuyer,
} from '@tender/contract';
import type { PromiseStatus } from '@tender/engine';
import { deleteFacts } from '../company/company.queries.js';
import { CalendarService } from '../calendar/calendar.service.js';
import { ENVIRONMENT, type Environment } from '../config/environment.js';
import { Database, type Transaction } from '../db/database.js';
import { insertBidEmail, insertBuyerQuestion } from '../emails/emails.queries.js';
import { EmailsService } from '../emails/emails.service.js';
import { deleteEndingContracts } from '../ending-contracts/ending-contracts.queries.js';
import { deleteShifts } from '../shifts/shifts.queries.js';
import type { VisitorId } from '../visitors/visitor-id.js';
import { lockVisitor } from '../visitors/visitors.queries.js';
import { useSavedAnswers } from '../writer/saved-answers.js';
import { decideApproval, decideFirstAnswer } from './approval.js';
import { alertAboutRules } from './bid-alert.js';
import {
  deleteBids,
  listBidTenders,
  deleteDraft,
  insertApprovals,
  insertFileCheck,
  insertPromises,
  moveBid,
  type PromiseApproval,
  readBid,
  stopBid,
} from './bids.queries.js';
import { insertDemoBid } from './demo-bid.js';
import { isExample, isFirstDraftOpen, readRules } from './bid-sources.js';
import { toBid, writeQuestion } from './saved-bid.js';
import { type WordFile, writeWordFile } from './word-file.js';

export type ApproveResult =
  | { kind: 'approved' }
  | { kind: 'notFound' }
  | { kind: 'tooLate' }
  | { kind: 'notSafe'; status: PromiseStatus };

export type WordFileResult =
  { kind: 'written'; file: WordFile } | { kind: 'notFound' } | { kind: 'notReady' };

export type BidChangeResult = 'saved' | 'notFound' | 'tooLate';

@Injectable()
export class BidsService {
  constructor(
    private readonly database: Database,
    private readonly emails: EmailsService,
    private readonly calendar: CalendarService,
    @Inject(ENVIRONMENT) private readonly environment: Environment,
  ) {}

  find(visitorId: VisitorId, bidId: string): Promise<Bid | null> {
    return this.database.asVisitor(visitorId, async (tx) => {
      await lockVisitor(tx, visitorId);
      const saved = await readBid(tx, visitorId, bidId);
      return saved && toBid(saved);
    });
  }

  async writeWordFile(visitorId: VisitorId, bidId: string): Promise<WordFileResult> {
    const bid = await this.find(visitorId, bidId);
    if (!bid) {
      return { kind: 'notFound' };
    }
    return bid.readiness.isReady
      ? { kind: 'written', file: await writeWordFile(bid) }
      : { kind: 'notReady' };
  }

  async replay(visitorId: VisitorId, bidId: string): Promise<boolean> {
    const oldTenderIds = await this.database.asVisitor(visitorId, async (tx) => {
      await lockVisitor(tx, visitorId);
      const old = await readBid(tx, visitorId, bidId);
      if (!old || !isExample(old)) {
        return null;
      }
      const bids = await listBidTenders(tx, visitorId);
      await deleteBids(tx, visitorId);
      await deleteShifts(tx, visitorId);
      await deleteEndingContracts(tx, visitorId);
      await deleteFacts(tx, visitorId);
      await insertDemoBid(tx, visitorId, { id: bidId, round: old.round + 1 });
      await this.saveAlert(tx, visitorId, bidId, null);
      return bids.map(({ tenderId }) => tenderId);
    });
    if (!oldTenderIds) {
      return false;
    }
    this.calendar.updateInBackground(visitorId, oldTenderIds);
    this.emails.sendWaiting(visitorId);
    return true;
  }

  async useNotice(visitorId: VisitorId, bidId: string, noticeId: string): Promise<BidChangeResult> {
    const result = await this.database.asVisitor(visitorId, async (tx) => {
      await lockVisitor(tx, visitorId);
      const saved = await readBid(tx, visitorId, bidId);
      if (!saved) {
        return 'notFound';
      }
      if (saved.nextNotice?.id !== noticeId || isFirstDraftOpen(saved)) {
        return 'tooLate';
      }
      await moveBid(tx, visitorId, bidId, noticeId);
      const moved = await readBid(tx, visitorId, bidId);
      if (moved) {
        await useSavedAnswers(tx, visitorId, moved);
      }
      await this.saveAlert(tx, visitorId, bidId, toBid(saved));
      return 'saved';
    });
    this.calendar.updateInBackground(visitorId);
    this.emails.sendWaiting(visitorId);
    return result;
  }

  checkFile(visitorId: VisitorId, bidId: string, check: FileCheck): Promise<BidChangeResult> {
    return this.database.asVisitor(visitorId, async (tx) => {
      await lockVisitor(tx, visitorId);
      const saved = await readBid(tx, visitorId, bidId);
      const fileNews = saved && toBid(saved).fileNews;
      if (!fileNews) {
        return 'notFound';
      }
      if (saved.notice.id !== check.noticeId || fileNews.check) {
        return 'tooLate';
      }
      await insertFileCheck(tx, visitorId, bidId, check);
      return 'saved';
    });
  }

  async askBuyer(
    visitorId: VisitorId,
    bidId: string,
    { noticeId, text }: QuestionToBuyer,
  ): Promise<BidChangeResult> {
    const result = await this.database.asVisitor(visitorId, async (tx) => {
      await lockVisitor(tx, visitorId);
      const saved = await readBid(tx, visitorId, bidId);
      const { buyerQuestion, fileNews } = saved ? toBid(saved) : {};
      if (!saved || !buyerQuestion || !fileNews) {
        return 'notFound';
      }
      const { askedAt, lastDay } = buyerQuestion;
      const isOver = lastDay !== null && Date.parse(lastDay) < Date.now();
      if (saved.notice.id !== noticeId || askedAt || isOver) {
        return 'tooLate';
      }
      const { subject } = writeQuestion(saved, fileNews.quotes);
      await insertBuyerQuestion(tx, visitorId, { bidId, noticeId }, { subject, body: text });
      return 'saved';
    });
    if (result === 'saved') {
      this.emails.sendWaiting(visitorId);
    }
    return result;
  }

  approve(
    visitorId: VisitorId,
    bidId: string,
    promiseKey: string,
    request: ApprovalRequest,
  ): Promise<ApproveResult> {
    return this.database.asVisitor(visitorId, async (tx) => {
      await lockVisitor(tx, visitorId);
      const saved = await readBid(tx, visitorId, bidId);
      const promise = saved?.promises.find(({ key }) => key === promiseKey);
      if (!saved || !promise) {
        return { kind: 'notFound' };
      }

      const decision = decideApproval(saved, promise, request);
      if (decision.kind !== 'approved') {
        return decision;
      }
      await insertApprovals(tx, visitorId, [
        { ...decision.wording, promiseId: promise.id, version: decision.version },
      ]);
      await deleteDraft(tx, visitorId, promise.id);
      return { kind: 'approved' };
    });
  }

  approveAll(
    visitorId: VisitorId,
    bidId: string,
    requests: readonly PromiseApprovalRequest[],
  ): Promise<ApproveResult> {
    return this.database.asVisitor(visitorId, async (tx) => {
      await lockVisitor(tx, visitorId);
      const saved = await readBid(tx, visitorId, bidId);
      if (!saved) {
        return { kind: 'notFound' };
      }
      const approvals: PromiseApproval[] = [];
      for (const { promiseId, ...request } of requests) {
        const promise = saved.promises.find(({ key }) => key === promiseId);
        const decision = promise && decideApproval(saved, promise, request);
        if (!decision) {
          return { kind: 'notFound' };
        }
        if (decision.kind !== 'approved') {
          return decision;
        }
        const { version, wording } = decision;
        approvals.push({ ...wording, promiseId: promise.id, version });
      }
      await insertApprovals(tx, visitorId, approvals);
      for (const { promiseId } of approvals) {
        await deleteDraft(tx, visitorId, promiseId);
      }
      return { kind: 'approved' };
    });
  }

  async stop(visitorId: VisitorId, bidId: string): Promise<BidChangeResult> {
    const result = await this.database.asVisitor(visitorId, async (tx) => {
      await lockVisitor(tx, visitorId);
      const saved = await readBid(tx, visitorId, bidId);
      if (!saved) {
        return 'notFound';
      }
      return (await stopBid(tx, visitorId, bidId)) ? 'saved' : 'tooLate';
    });
    this.calendar.updateInBackground(visitorId);
    return result;
  }

  answerRule(
    visitorId: VisitorId,
    bidId: string,
    ruleId: string,
    answer: FirstAnswer,
  ): Promise<ApproveResult> {
    return this.database.asVisitor(visitorId, async (tx) => {
      await lockVisitor(tx, visitorId);
      const saved = await readBid(tx, visitorId, bidId);
      const rule = saved && readRules(saved).find(({ id }) => id === ruleId);
      if (!saved || !rule) {
        return { kind: 'notFound' };
      }

      const decision = decideFirstAnswer(saved, rule, answer);
      if (decision.kind !== 'approved') {
        return decision;
      }
      const id = randomUUID();
      const promise = { id, key: ruleId, title: rule.title, outline: null };
      await insertPromises(tx, visitorId, bidId, [promise], saved.promises.length);
      await insertApprovals(tx, visitorId, [
        { ...decision.wording, promiseId: id, version: decision.version },
      ]);
      return { kind: 'approved' };
    });
  }

  private async saveAlert(
    tx: Transaction,
    visitorId: VisitorId,
    bidId: string,
    before: Bid | null,
  ): Promise<void> {
    const saved = await readBid(tx, visitorId, bidId);
    const alert = saved && alertAboutRules(before, toBid(saved), this.environment.APP_URL);
    if (alert) {
      await insertBidEmail(tx, visitorId, bidId, alert);
    }
  }
}
