import { randomUUID } from 'node:crypto';
import { demoDrafts, demoFacts, demoPromises, demoTender, type DemoWording } from '@tender/demo';
import { type Sources, withCurrentVersions, type Wording } from '@tender/engine';
import { insertFacts } from '../company/company.queries.js';
import type { Transaction } from '../db/database.js';
import { readTenderAt } from '../tenders/tenders.queries.js';
import type { VisitorId } from '../visitors/visitor-id.js';
import { insertApprovals, insertBid, insertDrafts, insertPromises } from './bids.queries.js';
import { readSources } from './saved-bid.js';

export async function insertDemoBid(
  tx: Transaction,
  visitorId: VisitorId,
  bidId: string,
): Promise<void> {
  const before = await readDemoSources(tx, demoTender.firstNoticeId);
  const after = await readDemoSources(tx, demoTender.changeNoticeId);
  const promises = demoPromises.map((promise) => ({ ...promise, promiseId: randomUUID() }));

  await insertFacts(tx, visitorId, demoFacts);
  await insertBid(tx, visitorId, bidId, demoTender.changeNoticeId);
  await insertPromises(
    tx,
    visitorId,
    bidId,
    promises.map(({ id, promiseId, title }) => ({ id: promiseId, key: id, title })),
  );
  await insertApprovals(
    tx,
    visitorId,
    promises.map(({ promiseId, ...promise }) => ({
      ...toWording(promise, before),
      promiseId,
      version: 1,
    })),
  );
  await insertDrafts(
    tx,
    visitorId,
    promises.flatMap(({ id, promiseId }) =>
      demoDrafts
        .filter((draft) => draft.promiseId === id)
        .map((draft) => ({ ...toWording(draft, after), promiseId, meaning: draft.meaning })),
    ),
  );
}

async function readDemoSources(tx: Transaction, noticeId: string): Promise<Sources> {
  const { ruleVersions } = await readTenderAt(tx, noticeId);
  return readSources({ ruleVersions, facts: [...demoFacts] });
}

function toWording({ answers, sentence, checks }: DemoWording, sources: Sources): Wording {
  const sourceVersions = Object.fromEntries(answers.map((sourceId) => [sourceId, 1]));
  return withCurrentVersions({ sentence, checks, sourceVersions }, sources);
}
