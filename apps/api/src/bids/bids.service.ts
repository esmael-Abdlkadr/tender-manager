import { Injectable } from '@nestjs/common';
import type { ApprovalRequest, Bid, FileCheck } from '@tender/contract';
import type { PromiseStatus } from '@tender/engine';
import { deleteFacts } from '../company/company.queries.js';
import { Database } from '../db/database.js';
import type { VisitorId } from '../visitors/visitor-id.js';
import { lockVisitor } from '../visitors/visitors.queries.js';
import { decideApproval } from './approval.js';
import {
  deleteBid,
  deleteDraft,
  insertApprovals,
  insertFileCheck,
  moveBid,
  readBid,
} from './bids.queries.js';
import { insertDemoBid } from './demo-bid.js';
import { toBid } from './saved-bid.js';

export type ApproveResult =
  | { kind: 'approved' }
  | { kind: 'notFound' }
  | { kind: 'tooLate' }
  | { kind: 'notSafe'; status: PromiseStatus };

export type BidChangeResult = 'saved' | 'notFound' | 'tooLate';

@Injectable()
export class BidsService {
  constructor(private readonly database: Database) {}

  find(visitorId: VisitorId, bidId: string): Promise<Bid | null> {
    return this.database.asVisitor(visitorId, async (tx) => {
      await lockVisitor(tx, visitorId);
      const saved = await readBid(tx, visitorId, bidId);
      return saved && toBid(saved);
    });
  }

  replay(visitorId: VisitorId, bidId: string): Promise<boolean> {
    return this.database.asVisitor(visitorId, async (tx) => {
      await lockVisitor(tx, visitorId);
      const old = await deleteBid(tx, visitorId, bidId);
      if (!old) {
        return false;
      }
      await deleteFacts(tx, visitorId);
      await insertDemoBid(tx, visitorId, { id: bidId, round: old.round + 1 });
      return true;
    });
  }

  useNotice(visitorId: VisitorId, bidId: string, noticeId: string): Promise<BidChangeResult> {
    return this.database.asVisitor(visitorId, async (tx) => {
      await lockVisitor(tx, visitorId);
      const saved = await readBid(tx, visitorId, bidId);
      if (!saved) {
        return 'notFound';
      }
      const { latestNotice, notice } = saved;
      if (latestNotice.id !== noticeId || latestNotice.id === notice.id) {
        return 'tooLate';
      }
      await moveBid(tx, visitorId, bidId, noticeId);
      return 'saved';
    });
  }

  checkFile(visitorId: VisitorId, bidId: string, check: FileCheck): Promise<BidChangeResult> {
    return this.database.asVisitor(visitorId, async (tx) => {
      await lockVisitor(tx, visitorId);
      const saved = await readBid(tx, visitorId, bidId);
      if (!saved || !toBid(saved).fileNews) {
        return 'notFound';
      }
      if (saved.notice.id !== check.noticeId || saved.fileCheck) {
        return 'tooLate';
      }
      await insertFileCheck(tx, visitorId, bidId, check);
      return 'saved';
    });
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
}
