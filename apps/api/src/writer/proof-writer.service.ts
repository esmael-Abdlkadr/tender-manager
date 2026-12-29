import { isDeepStrictEqual } from 'node:util';
import { Injectable } from '@nestjs/common';
import { AiService } from '../ai/ai.service.js';
import { readBid, type SavedBid, saveDrafts } from '../bids/bids.queries.js';
import { Database } from '../db/database.js';
import type { VisitorId } from '../visitors/visitor-id.js';
import { lockVisitor } from '../visitors/visitors.queries.js';
import { findUnusedProofs, writeWithProofs } from './proof-answers.js';

export type ProofWriting = { written: number; waiting: number };

@Injectable()
export class ProofWriterService {
  constructor(
    private readonly database: Database,
    private readonly ai: AiService,
  ) {}

  async write(visitorId: VisitorId, bidId: string): Promise<ProofWriting> {
    const before = await this.database.asVisitor(visitorId, (tx) => readBid(tx, visitorId, bidId));
    const promises = before && !before.stoppedAt ? findUnusedProofs(before) : [];
    if (!before || promises.length === 0) {
      return { written: 0, waiting: 0 };
    }
    const result = await writeWithProofs(
      (task, input) => this.ai.ask(visitorId, task, input),
      before,
      promises,
    );
    if (result.kind !== 'written') {
      return { written: 0, waiting: promises.length };
    }
    return this.database.asVisitor(visitorId, async (tx) => {
      await lockVisitor(tx, visitorId);
      const now = await readBid(tx, visitorId, bidId);
      if (!now || !isDeepStrictEqual(whatTheAiSaw(before), whatTheAiSaw(now))) {
        return { written: 0, waiting: promises.length };
      }
      const open = new Set(findUnusedProofs(now).map(({ id }) => id));
      const drafts = result.drafts.filter(({ promiseId }) => open.has(promiseId));
      await saveDrafts(tx, visitorId, drafts);
      return { written: drafts.length, waiting: open.size - drafts.length };
    });
  }
}

function whatTheAiSaw({ facts, notice, ruleVersions, stoppedAt }: SavedBid) {
  return { facts, noticeId: notice.id, ruleVersions, stoppedAt };
}
