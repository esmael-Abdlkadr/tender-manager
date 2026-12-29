import { randomUUID } from 'node:crypto';
import { demoFacts, demoPromises, demoTender } from '@tender/demo';
import { type Sources, withCurrentVersions } from '@tender/engine';
import { findAnswer } from '../ai/ai.queries.js';
import type { AskAi } from '../ai/ai.service.js';
import { insertFacts } from '../company/company.queries.js';
import type { Transaction } from '../db/database.js';
import { readTenderAt, type TenderAtNotice } from '../tenders/tenders.queries.js';
import type { VisitorId } from '../visitors/visitor-id.js';
import { writeDraft } from '../writer/sentence-draft.js';
import {
  type BidStart,
  insertApprovals,
  insertBid,
  insertPromises,
  type SavedBid,
  saveDrafts,
  type SavedPromise,
} from './bids.queries.js';
import { readSources, toBid } from './saved-bid.js';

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
  await saveDrafts(tx, visitorId, await readSavedDrafts(tx, saved));
}

export function createDemoBid(
  start: BidStart,
  before: TenderAtNotice,
  after: TenderAtNotice,
): SavedBid {
  const facts = [...demoFacts];
  const sources = readSources({ facts, ruleVersions: before.ruleVersions });
  return {
    ...after,
    ...start,
    latestNotice: after.notice,
    fileRules: [],
    fileCheck: null,
    buyerQuestion: null,
    facts,
    promises: createPromises(sources),
  };
}

export function findOpenPromises(saved: SavedBid): SavedPromise[] {
  const { openPromises } = toBid(saved).readiness;
  return saved.promises.filter(({ key }) => openPromises.includes(key));
}

function createPromises(sources: Sources): SavedPromise[] {
  return demoPromises.map(({ answers, checks, id: key, sentence, title }) => {
    const id = randomUUID();
    const sourceVersions = Object.fromEntries(answers.map((sourceId) => [sourceId, 1]));
    const wording = withCurrentVersions({ sentence, checks, sourceVersions }, sources);
    return {
      id,
      key,
      title,
      approval: { ...wording, promiseId: id, version: 1 },
      draft: null,
      job: null,
    };
  });
}

async function readSavedDrafts(tx: Transaction, saved: SavedBid) {
  const askSaved: AskAi = async (task, input) => {
    const answer = await findAnswer(tx, task, input);
    return answer ? { kind: 'answered', isSaved: true, ...answer } : { kind: 'notConnected' };
  };

  const drafts = [];
  for (const promise of findOpenPromises(saved)) {
    const result = await writeDraft(askSaved, saved, promise);
    if (result.kind === 'written') {
      drafts.push(result.draft);
    }
  }
  return drafts;
}
