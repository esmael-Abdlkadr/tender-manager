import { randomUUID } from 'node:crypto';
import { demoDrafts, demoFacts, demoPromises, demoTender, type DemoWording } from '@tender/demo';
import { type Sources, withCurrentVersions, type Wording } from '@tender/engine';
import { insertFacts } from '../company/company.queries.js';
import type { Transaction } from '../db/database.js';
import { readTenderAt } from '../tenders/tenders.queries.js';
import type { VisitorId } from '../visitors/visitor-id.js';
import {
  insertApprovals,
  insertBid,
  insertDrafts,
  insertPromises,
  moveBidToNotice,
  type PromiseDraft,
} from './bids.queries.js';
import { readSources } from './saved-bid.js';

type PromiseIds = ReadonlyMap<string, string>;

export async function insertDemoBid(
  tx: Transaction,
  visitorId: VisitorId,
  bidId: string,
): Promise<PromiseIds> {
  const sources = await readDemoSources(tx, demoTender.firstNoticeId);
  const promises = demoPromises.map((promise) => ({ ...promise, id: randomUUID() }));

  await insertFacts(tx, visitorId, demoFacts);
  await insertBid(tx, visitorId, bidId, demoTender.firstNoticeId);
  await insertPromises(
    tx,
    visitorId,
    bidId,
    promises.map(({ id, title }) => ({ id, title })),
  );
  await insertApprovals(
    tx,
    visitorId,
    promises.map((promise) => ({
      ...toWording(promise, sources),
      promiseId: promise.id,
      version: 1,
    })),
  );

  return new Map(promises.map(({ key, id }) => [key, id]));
}

export async function playBuyerChange(
  tx: Transaction,
  visitorId: VisitorId,
  bidId: string,
  promiseIds: PromiseIds,
): Promise<void> {
  const sources = await readDemoSources(tx, demoTender.changeNoticeId);
  const drafts = demoDrafts.flatMap((draft): PromiseDraft[] => {
    const promiseId = promiseIds.get(draft.promiseKey);
    return promiseId ? [{ ...toWording(draft, sources), promiseId, meaning: draft.meaning }] : [];
  });

  await moveBidToNotice(tx, visitorId, bidId, demoTender.changeNoticeId);
  await insertDrafts(tx, visitorId, drafts);
}

async function readDemoSources(tx: Transaction, noticeId: string): Promise<Sources> {
  const { ruleVersions } = await readTenderAt(tx, noticeId);
  return readSources({ ruleVersions, facts: [...demoFacts] });
}

function toWording({ answers, sentence, checks }: DemoWording, sources: Sources): Wording {
  const sourceVersions = Object.fromEntries(answers.map((sourceId) => [sourceId, 1]));
  return withCurrentVersions({ sentence, checks, sourceVersions }, sources);
}
