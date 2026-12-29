import { randomUUID } from 'node:crypto';
import type { Fact } from '@tender/contract';
import { demoFacts, type DemoPromise, demoPromises, demoTender } from '@tender/demo';
import { type Sources, withCurrentVersions, type Wording } from '@tender/engine';
import { insertFacts, listFacts } from '../company/company.queries.js';
import type { Transaction } from '../db/database.js';
import { readTenderAt, type TenderAtNotice } from '../tenders/tenders.queries.js';
import type { VisitorId } from '../visitors/visitor-id.js';
import { useSavedAnswers } from '../writer/saved-answers.js';
import {
  type BidStart,
  insertApprovals,
  insertBid,
  insertPromises,
  type SavedBid,
  type SavedPromise,
} from './bids.queries.js';
import type { Outline } from './outline.js';
import { readSources } from './bid-sources.js';

export async function insertDemoBid(
  tx: Transaction,
  visitorId: VisitorId,
  start: BidStart,
): Promise<void> {
  const before = await readTenderAt(tx, demoTender.firstNoticeId);
  const after = await readTenderAt(tx, demoTender.changeNoticeId);
  const saved = createDemoBid(start, before, after);

  await insertFacts(tx, visitorId, saved.facts);
  await insertBid(tx, visitorId, start, after.notice.id);
  await insertPromises(tx, visitorId, start.id, saved.promises);
  await insertApprovals(
    tx,
    visitorId,
    saved.promises.flatMap(({ approval }) => approval ?? []),
  );
  await useSavedAnswers(tx, visitorId, saved);
}

export function createDemoBid(
  start: BidStart,
  before: TenderAtNotice,
  after: TenderAtNotice,
): SavedBid {
  const facts = [...demoFacts];
  const sources = readSources({ facts, ruleVersions: before.ruleVersions });
  return createBid(start, after, facts, (promise) => {
    const id = randomUUID();
    const approval = { ...readWording(promise, sources), promiseId: id, version: 1 };
    return { id, approval, outline: null };
  });
}

export async function insertBlankBid(
  tx: Transaction,
  visitorId: VisitorId,
  start: BidStart,
): Promise<void> {
  const first = await readTenderAt(tx, demoTender.firstNoticeId);
  const { notice, promises } = createBlankBid(start, first, await listFacts(tx, visitorId));
  await insertBid(tx, visitorId, start, notice.id);
  await insertPromises(tx, visitorId, start.id, promises);
}

export function createBlankBid(start: BidStart, first: TenderAtNotice, facts: Fact[]): SavedBid {
  const sources = readSources({ facts, ruleVersions: first.ruleVersions });
  return createBid(start, first, facts, (promise) => ({
    id: randomUUID(),
    approval: null,
    outline: readOutline(promise, sources),
  }));
}

function createBid(
  start: BidStart,
  tender: TenderAtNotice,
  facts: Fact[],
  startPromise: (promise: DemoPromise) => Pick<SavedPromise, 'id' | 'approval' | 'outline'>,
): SavedBid {
  return {
    ...tender,
    ...start,
    nextNotice: null,
    firstDraft: null,
    fileRules: [],
    fileCheck: null,
    buyerQuestion: null,
    facts,
    ownFactIds: [],
    stoppedAt: null,
    questions: [],
    objections: [],
    promises: demoPromises.map((promise) => ({
      ...startPromise(promise),
      key: promise.id,
      title: promise.title,
      draft: null,
      job: null,
    })),
  };
}

function readOutline(promise: DemoPromise, sources: Sources): Outline {
  const { checks, sourceVersions } = readWording({ ...promise, sentence: '' }, sources);
  return { question: promise.question, checks, sourceVersions };
}

function readWording({ answers, checks, sentence }: DemoPromise, sources: Sources): Wording {
  const sourceVersions = Object.fromEntries(answers.map((sourceId) => [sourceId, 1]));
  return withCurrentVersions({ sentence, checks, sourceVersions }, sources);
}
