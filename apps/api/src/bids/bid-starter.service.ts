import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import type { Value } from '@tender/engine';
import { listFacts } from '../company/company.queries.js';
import { Database } from '../db/database.js';
import type { FoundTenderRow } from '../scout/found-tender.js';
import { FindTender } from '../tenders/find-tender.js';
import { readNotice, readReleases } from '../tenders/notice-reader.js';
import {
  insertTender,
  listTenderIds,
  type NoticeRow,
  readLatestTender,
} from '../tenders/tenders.queries.js';
import type { VisitorId } from '../visitors/visitor-id.js';
import { lockVisitor } from '../visitors/visitors.queries.js';
import { insertOwnFact } from './bid-facts.js';
import {
  insertBid,
  insertPromises,
  listBidTenders,
  type PromiseDraft,
  saveDrafts,
} from './bids.queries.js';
import { countParts, type NewPromise, planBid } from './new-bid.js';

export type StartResult =
  | { kind: 'started'; bidId: string; price: Value }
  | { kind: 'manyParts'; count: number }
  | { kind: 'noLimits' }
  | { kind: 'exists' };

@Injectable()
export class BidStarterService {
  constructor(
    private readonly database: Database,
    private readonly findTender: FindTender,
  ) {}

  async start(visitorId: VisitorId, found: FoundTenderRow): Promise<StartResult> {
    const { startsAt, value } = found;
    if (!startsAt || !value) {
      return { kind: 'noLimits' };
    }
    const notice = await this.readLatestNotice(found.id);
    const count = countParts(notice.sections);
    if (count > 1) {
      return { kind: 'manyParts', count };
    }

    return this.database.asVisitor(visitorId, async (tx) => {
      await lockVisitor(tx, visitorId);
      const known = await listBidTenders(tx, visitorId);
      if (known.some(({ tenderId }) => tenderId === found.id)) {
        return { kind: 'exists' };
      }
      const facts = await listFacts(tx, visitorId);
      const { price, promises, rules } = planBid({ ...found, startsAt, value }, notice, facts);
      await insertTender(tx, found, notice, rules);

      const latest = await readLatestTender(tx, found.id);
      const savedRules = new Set(latest.ruleVersions.map(({ ruleId }) => ruleId));
      const ruleIds = new Set(rules.map(({ ruleId }) => ruleId));
      const isKnown = (sourceId: string) => !ruleIds.has(sourceId) || savedRules.has(sourceId);
      const bidId = randomUUID();
      await insertBid(tx, visitorId, { id: bidId, round: 1 }, latest.notice.id);
      await insertOwnFact(tx, visitorId, bidId, price);
      const usable = promises
        .filter(({ outline }) => Object.keys(outline?.sourceVersions ?? {}).every(isKnown))
        .map((promise) => ({ ...promise, id: randomUUID() }));
      await insertPromises(tx, visitorId, bidId, usable);
      await saveDrafts(tx, visitorId, usable.flatMap(toReadyDraft));
      return { kind: 'started', bidId, price: price.value };
    });
  }

  private async readLatestNotice(tenderId: string): Promise<NoticeRow> {
    const saved = await this.database.asSystem(async (tx) =>
      (await listTenderIds(tx)).includes(tenderId) ? readLatestTender(tx, tenderId) : null,
    );
    if (saved) {
      return saved.notice;
    }
    const release = readReleases(await this.findTender.readRecord(tenderId)).at(-1);
    if (!release) {
      throw new Error(`The tender ${tenderId} has no notice`);
    }
    return { ...readNotice(release), tenderId };
  }
}

function toReadyDraft({ id: promiseId, ready }: NewPromise & { id: string }): PromiseDraft[] {
  return ready
    ? [
        {
          ...ready,
          promiseId,
          meaning: 'Code wrote this sentence from our facts and checked the limits.',
          unproven: [],
          model: 'code',
          answeredAt: new Date(),
          isSavedAnswer: false,
        },
      ]
    : [];
}
