import { isDeepStrictEqual } from 'node:util';
import { Inject, Injectable } from '@nestjs/common';
import { type Fact, type FactChange, isPossibleFact } from '@tender/contract';
import { alertAboutBreak } from '../bids/bid-alert.js';
import { readBid, type SavedBid } from '../bids/bids.queries.js';
import { toBid } from '../bids/saved-bid.js';
import { ENVIRONMENT, type Environment } from '../config/environment.js';
import { Database, type Transaction } from '../db/database.js';
import { insertBidEmail } from '../emails/emails.queries.js';
import { EmailsService } from '../emails/emails.service.js';
import type { VisitorId } from '../visitors/visitor-id.js';
import { findVisitor, lockVisitor } from '../visitors/visitors.queries.js';
import { insertFacts } from './company.queries.js';

export type ChangeFactResult =
  | { kind: 'saved'; fact: Fact }
  | { kind: 'notFound' }
  | { kind: 'tooLate' }
  | { kind: 'wrongKind' }
  | { kind: 'impossible' };

@Injectable()
export class CompanyService {
  constructor(
    private readonly database: Database,
    private readonly emails: EmailsService,
    @Inject(ENVIRONMENT) private readonly environment: Environment,
  ) {}

  async changeFact(
    visitorId: VisitorId,
    factId: string,
    change: FactChange,
  ): Promise<ChangeFactResult> {
    const result = await this.database.asVisitor(visitorId, (tx) =>
      this.saveFact(tx, visitorId, factId, change),
    );
    this.emails.sendWaiting(visitorId);
    return result;
  }

  private async saveFact(
    tx: Transaction,
    visitorId: VisitorId,
    factId: string,
    change: FactChange,
  ): Promise<ChangeFactResult> {
    await lockVisitor(tx, visitorId);
    const visit = await findVisitor(tx, visitorId);
    const before = visit && (await readBid(tx, visitorId, visit.bidId));
    const current = before?.facts.find(({ id }) => id === factId);
    if (!before || !current) {
      return { kind: 'notFound' };
    }
    if (current.version !== change.version) {
      return { kind: 'tooLate' };
    }
    if (current.value.kind !== change.value.kind) {
      return { kind: 'wrongKind' };
    }
    if (!isPossibleFact(factId, change.value)) {
      return { kind: 'impossible' };
    }
    if (isDeepStrictEqual(current.value, change.value)) {
      return { kind: 'saved', fact: current };
    }

    const fact = { ...current, version: current.version + 1, value: change.value };
    await insertFacts(tx, visitorId, [fact]);
    await this.saveAlert(tx, visitorId, before, fact);
    return { kind: 'saved', fact };
  }

  private async saveAlert(
    tx: Transaction,
    visitorId: VisitorId,
    before: SavedBid,
    changed: Fact,
  ): Promise<void> {
    const facts = before.facts.map((fact) => (fact.id === changed.id ? changed : fact));
    const old = before.facts.find(({ id }) => id === changed.id);
    const cause = { ...changed, before: old?.value ?? null };
    const after = toBid({ ...before, facts });

    const alert = alertAboutBreak(toBid(before), after, [cause], this.environment.APP_URL);
    if (alert) {
      await insertBidEmail(tx, visitorId, before.id, alert);
    }
  }
}
