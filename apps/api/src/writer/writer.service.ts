import { isDeepStrictEqual } from 'node:util';
import { Injectable } from '@nestjs/common';
import type { JobFailure } from '@tender/contract';
import { AiService, type AskAi, quickly } from '../ai/ai.service.js';
import { isExample } from '../bids/bid-sources.js';
import { readBid, type SavedBid, saveDrafts, type SavedPromise } from '../bids/bids.queries.js';
import { Database } from '../db/database.js';
import type { VisitorId } from '../visitors/visitor-id.js';
import { lockVisitor } from '../visitors/visitors.queries.js';
import { hasProof, writeWithProofs } from './proof-answers.js';
import { type DraftResult, writeDraft } from './sentence-draft.js';
import { useProofs } from './use-proofs.js';
import { writeSentence } from './write-sentence.js';

export type PromiseAddress = { bidId: string; promiseId: string };
export type WriteStep = 'writing' | 'checking';
export type WriteResult = { kind: 'saved' } | { kind: JobFailure };

type Work = { saved: SavedBid; promise: SavedPromise };

const writingTasks = new Set([useProofs.name, writeSentence.name]);

@Injectable()
export class WriterService {
  constructor(
    private readonly database: Database,
    private readonly ai: AiService,
  ) {}

  async write(
    visitorId: VisitorId,
    address: PromiseAddress,
    onStep: (step: WriteStep) => Promise<void>,
    atSpeed: (ask: AskAi) => AskAi = (ask) => ask,
  ): Promise<WriteResult> {
    const before = await this.database.asVisitor(visitorId, async (tx) =>
      findWork(await readBid(tx, visitorId, address.bidId), address),
    );
    if (!before) {
      return { kind: 'tooLate' };
    }

    const ask: AskAi = async (task, input) => {
      await onStep(writingTasks.has(task.name) ? 'writing' : 'checking');
      return this.ai.ask(visitorId, task, input);
    };
    const askAtSpeed = isExample(before.saved) ? atSpeed(ask) : quickly(ask);
    const result = await writeOne(askAtSpeed, before);
    if (result.kind !== 'written') {
      return result;
    }

    return this.database.asVisitor(visitorId, async (tx) => {
      await lockVisitor(tx, visitorId);
      const now = findWork(await readBid(tx, visitorId, address.bidId), address);
      if (!now || !isDeepStrictEqual(whatTheAiSaw(before), whatTheAiSaw(now))) {
        return { kind: 'tooLate' };
      }
      await saveDrafts(tx, visitorId, [result.draft]);
      return { kind: 'saved' };
    });
  }
}

async function writeOne(ask: AskAi, { promise, saved }: Work): Promise<DraftResult> {
  if (!hasProof(saved, promise)) {
    return writeDraft(ask, saved, promise);
  }
  const result = await writeWithProofs(ask, saved, [promise]);
  if (result.kind !== 'written') {
    return result;
  }
  const [draft] = result.drafts;
  return draft ? { kind: 'written', draft } : { kind: 'noAnswer' };
}

function findWork(saved: SavedBid | null, { promiseId }: PromiseAddress): Work | null {
  const promise = saved?.promises.find(({ id }) => id === promiseId);
  return saved && promise ? { saved, promise } : null;
}

function whatTheAiSaw({ saved, promise }: Work) {
  const { facts, notice, ruleVersions } = saved;
  const { approval, draft } = promise;
  return { approval, draft, facts, noticeId: notice.id, ruleVersions };
}
