import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { insertDemoBid } from '../bids/demo-bid.js';
import { Database } from '../db/database.js';
import { type VisitorId, visitorIdSchema } from './visitor-id.js';
import { findVisitor, insertVisitor } from './visitors.queries.js';

export type ActiveVisitor = { id: VisitorId; bidId: string; startedAt: Date };

@Injectable()
export class VisitorsService {
  constructor(private readonly database: Database) {}

  async resumeOrStart(knownId: VisitorId | null): Promise<ActiveVisitor> {
    return (knownId && (await this.resume(knownId))) ?? this.start();
  }

  private async resume(visitorId: VisitorId): Promise<ActiveVisitor | null> {
    const found = await this.database.asVisitor(visitorId, (tx) => findVisitor(tx, visitorId));
    return found && { id: visitorId, ...found };
  }

  private start(): Promise<ActiveVisitor> {
    const visitorId = visitorIdSchema.parse(randomUUID());
    const bidId = randomUUID();
    return this.database.asVisitor(visitorId, async (tx) => {
      const { startedAt } = await insertVisitor(tx, visitorId);
      await insertDemoBid(tx, visitorId, { id: bidId, round: 1 });
      return { id: visitorId, bidId, startedAt };
    });
  }
}
