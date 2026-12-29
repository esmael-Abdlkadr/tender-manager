import { isDeepStrictEqual } from 'node:util';
import { Injectable } from '@nestjs/common';
import type { Fact, FactChange } from '@tender/contract';
import { Database } from '../db/database.js';
import type { VisitorId } from '../visitors/visitor-id.js';
import { lockVisitor } from '../visitors/visitors.queries.js';
import { insertFacts, listFacts } from './company.queries.js';

export type ChangeFactResult =
  | { kind: 'saved'; fact: Fact }
  | { kind: 'notFound' }
  | { kind: 'tooLate' }
  | { kind: 'wrongKind' };

@Injectable()
export class CompanyService {
  constructor(private readonly database: Database) {}

  changeFact(visitorId: VisitorId, factId: string, change: FactChange): Promise<ChangeFactResult> {
    return this.database.asVisitor(visitorId, async (tx) => {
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
      if (isDeepStrictEqual(current.value, change.value)) {
        return { kind: 'saved', fact: current };
      }

      const fact = { ...current, version: current.version + 1, value: change.value };
      await insertFacts(tx, visitorId, [fact]);
      return { kind: 'saved', fact };
    });
  }
}
