import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { Database } from '../db/database.js';
import { type VisitorId, visitorIdSchema } from './visitor-id.js';
import { findVisitor, insertVisitor, type VisitorRow } from './visitors.queries.js';

export type ActiveVisitor = { id: VisitorId; startedAt: Date };

@Injectable()
export class VisitorsService {
  constructor(private readonly database: Database) {}

  async resumeOrStart(knownId: VisitorId | null): Promise<ActiveVisitor> {
    return (knownId && (await this.resume(knownId))) ?? this.start();
  }

  private async resume(visitorId: VisitorId): Promise<ActiveVisitor | null> {
    const row = await this.database.asVisitor(visitorId, (tx) => findVisitor(tx, visitorId));
    return row ? toActiveVisitor(visitorId, row) : null;
  }

  private async start(): Promise<ActiveVisitor> {
    const visitorId = visitorIdSchema.parse(randomUUID());
    const row = await this.database.asVisitor(visitorId, (tx) => insertVisitor(tx, visitorId));
    return toActiveVisitor(visitorId, row);
  }
}

function toActiveVisitor(id: VisitorId, row: VisitorRow): ActiveVisitor {
  return { id, startedAt: row.startedAt };
}
