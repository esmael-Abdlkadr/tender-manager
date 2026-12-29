import { randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import type {
  ApprovalRequest,
  Bid,
  FileCheck,
  FirstAnswer,
  QuestionToBuyer,
} from '@tender/contract';
import type { PromiseStatus } from '@tender/engine';
import { deleteFacts } from '../company/company.queries.js';
import { ENVIRONMENT, type Environment } from '../config/environment.js';
import { Database, type Transaction } from '../db/database.js';
import { insertBidEmail, insertBuyerQuestion } from '../emails/emails.queries.js';
import { EmailsService } from '../emails/emails.service.js';
import type { VisitorId } from '../visitors/visitor-id.js';
import { lockVisitor } from '../visitors/visitors.queries.js';
import { useSavedAnswers } from '../writer/saved-answers.js';
import { decideApproval, decideFirstAnswer } from './approval.js';
import { alertAboutRules } from './bid-alert.js';
import {
  deleteBid,
  deleteDraft,
  insertApprovals,
  insertFileCheck,
  insertPromises,
  moveBid,
  readBid,
} from './bids.queries.js';
import { insertDemoBid } from './demo-bid.js';
import { isFirstDraftOpen, readRules, toBid, writeQuestion } from './saved-bid.js';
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
    const isReplayed = await this.database.asVisitor(visitorId, async (tx) => {
      await lockVisitor(tx, visitorId);
      const old = await deleteBid(tx, visitorId, bidId);
      if (!old) {
        return false;
      }
      await deleteFacts(tx, visitorId);
      await insertDemoBid(tx, visitorId, { id: bidId, round: old.round + 1 });
      await this.saveAlert(tx, visitorId, bidId, null);
      return true;
    });
    this.emails.sendWaiting(visitorId);
    return isReplayed;
  }

  async useNotice(visitorId: VisitorId, bidId: string, noticeId: string): Promise<BidChangeResult> {
    const result = await this.database.asVisitor(visitorId, async (tx) => {
      await lockVisitor(tx, visitorId);
      const saved = await readBid(tx, visitorId, bidId);
      if (!saved) {
        return 'notFound';
      }
      const { latestNotice, notice } = saved;
      const isNews = latestNotice.id === noticeId && latestNotice.id !== notice.id;
      if (!isNews || isFirstDraftOpen(saved)) {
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
