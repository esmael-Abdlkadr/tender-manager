import { isDeepStrictEqual } from 'node:util';
import { Injectable } from '@nestjs/common';
import type { JobFailure } from '@tender/contract';
import { AiService, type AskAi, quickly } from '../ai/ai.service.js';
import { isExample } from '../bids/bid-sources.js';
import { readBid, type SavedBid, saveDrafts, type SavedPromise } from '../bids/bids.queries.js';
import { Database } from '../db/database.js';
import type { VisitorId } from '../visitors/visitor-id.js';
import { lockVisitor } from '../visitors/visitors.queries.js';
import { writeDraft } from './sentence-draft.js';
import { writeSentence } from './write-sentence.js';

export type PromiseAddress = { bidId: string; promiseId: string };
export type WriteStep = 'writing' | 'checking';
export type WriteResult = { kind: 'saved' } | { kind: JobFailure };

type Work = { saved: SavedBid; promise: SavedPromise };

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
      await onStep(task.name === writeSentence.name ? 'writing' : 'checking');
      return this.ai.ask(visitorId, task, input);
    };
    const askAtSpeed = isExample(before.saved) ? atSpeed(ask) : quickly(ask);
    const result = await writeDraft(askAtSpeed, before.saved, before.promise);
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

function findWork(saved: SavedBid | null, { promiseId }: PromiseAddress): Work | null {
  const promise = saved?.promises.find(({ id }) => id === promiseId);
  return saved && promise ? { saved, promise } : null;
}

function whatTheAiSaw({ saved, promise }: Work) {
  const { facts, notice, ruleVersions } = saved;
  const { approval, draft } = promise;
  return { approval, draft, facts, noticeId: notice.id, ruleVersions };
}
