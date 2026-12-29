import { Injectable } from '@nestjs/common';
import type { ApprovalRequest, Bid } from '@tender/contract';
import type { PromiseStatus } from '@tender/engine';
import { deleteFacts } from '../company/company.queries.js';
import { Database } from '../db/database.js';
import type { VisitorId } from '../visitors/visitor-id.js';
import { lockVisitor } from '../visitors/visitors.queries.js';
import { decideApproval } from './approval.js';
import {
  deleteBid,
  deleteDraft,
  findBidIdOfPromise,
  insertApprovals,
  readBid,
} from './bids.queries.js';
import { insertDemoBid, playBuyerChange } from './demo-bid.js';
import { toBid } from './saved-bid.js';

export type ApproveResult =
  | { kind: 'approved' }
  | { kind: 'notFound' }
  | { kind: 'tooLate' }
  | { kind: 'notSafe'; status: PromiseStatus };

@Injectable()
export class BidsService {
  constructor(private readonly database: Database) {}

  find(visitorId: VisitorId, bidId: string): Promise<Bid | null> {
    return this.database.asVisitor(visitorId, async (tx) => {
      const saved = await readBid(tx, visitorId, bidId);
      return saved && toBid(saved);
    });
  }

  replay(visitorId: VisitorId, bidId: string): Promise<boolean> {
    return this.database.asVisitor(visitorId, async (tx) => {
      await lockVisitor(tx, visitorId);
      if (!(await deleteBid(tx, visitorId, bidId))) {
        return false;
      }
      await deleteFacts(tx, visitorId);
      const promiseIds = await insertDemoBid(tx, visitorId, bidId);
      await playBuyerChange(tx, visitorId, bidId, promiseIds);
      return true;
    });
  }

  approve(
    visitorId: VisitorId,
    promiseId: string,
    request: ApprovalRequest,
  ): Promise<ApproveResult> {
    return this.database.asVisitor(visitorId, async (tx) => {
      await lockVisitor(tx, visitorId);
      const bidId = await findBidIdOfPromise(tx, visitorId, promiseId);
      const saved = bidId && (await readBid(tx, visitorId, bidId));
      const promise = saved && saved.promises.find(({ id }) => id === promiseId);
      if (!saved || !promise) {
        return { kind: 'notFound' };
      }

      const decision = decideApproval(saved, promise, request);
      if (decision.kind !== 'approved') {
        return decision;
      }
      await insertApprovals(tx, visitorId, [
        { ...decision.wording, promiseId, version: decision.version },
      ]);
      await deleteDraft(tx, visitorId, promiseId);
      return { kind: 'approved' };
    });
  }
}
