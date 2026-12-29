import { isDeepStrictEqual } from 'node:util';
import { Inject, Injectable } from '@nestjs/common';
import { type Fact, type FactChange, isPossibleFact } from '@tender/contract';
import type { Value } from '@tender/engine';
import { ENVIRONMENT, type Environment } from '../config/environment.js';
import { Database, type Transaction } from '../db/database.js';
import { EmailsService } from '../emails/emails.service.js';
import type { VisitorId } from '../visitors/visitor-id.js';
import { lockVisitor } from '../visitors/visitors.queries.js';
import { insertFacts, listFacts } from './company.queries.js';
import { saveCompanyFact } from './save-fact.js';

export type FactReplacement = { factId: string; before: Value; after: Value };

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

  replaceFact(visitorId: VisitorId, { after, before, factId }: FactReplacement): Promise<boolean> {
    return this.database.asVisitor(visitorId, async (tx) => {
      await lockVisitor(tx, visitorId);
      const current = (await listFacts(tx, visitorId)).find(({ id }) => id === factId);
      if (!current || !isDeepStrictEqual(current.value, before)) {
        return false;
      }
      await insertFacts(tx, visitorId, [
        { ...current, version: current.version + 1, value: after },
      ]);
      return true;
    });
  }

  private async saveFact(
    tx: Transaction,
    visitorId: VisitorId,
    factId: string,
    change: FactChange,
  ): Promise<ChangeFactResult> {
    await lockVisitor(tx, visitorId);
    const current = (await listFacts(tx, visitorId)).find(({ id }) => id === factId);
    if (!current) {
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
    await saveCompanyFact(tx, visitorId, current, fact, this.environment.APP_URL);
    return { kind: 'saved', fact };
  }
}
