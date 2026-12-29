import { isDeepStrictEqual } from 'node:util';
import { Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import type { FirstDraft } from '@tender/contract';
import { AiService, type AskAi, quickly } from '../ai/ai.service.js';
import {
  deleteBid,
  readBid,
  type SavedBid,
  saveDrafts,
  type SavedPromise,
} from '../bids/bids.queries.js';
import { insertBlankBid } from '../bids/demo-bid.js';
import { isExample, isFirstDraftOpen } from '../bids/bid-sources.js';
import { Database, type Transaction } from '../db/database.js';
import { insertObjections, type NewObjection } from '../helpers/helpers.queries.js';
import { closeOpenJobs } from '../jobs/jobs.queries.js';
import type { VisitorId } from '../visitors/visitor-id.js';
import { lockVisitor } from '../visitors/visitors.queries.js';
import { answeredRules } from '../writer/sentence-input.js';
import { type AnswersResult, draftAnswers } from './draft-answers.js';
import { findUnprovenAnswers } from './find-unproven-answers.js';
import { startFirstDraft, updateFirstDraft } from './first-draft.queries.js';

type Work = { draftId: string; saved: SavedBid };

@Injectable()
export class FirstDraftService implements OnModuleDestroy {
  private readonly logger = new Logger(FirstDraftService.name);
  private readonly running = new Set<Promise<void>>();

  constructor(
    private readonly database: Database,
    private readonly ai: AiService,
  ) {}

  async onModuleDestroy(): Promise<void> {
    await Promise.all(this.running);
  }

  async start(visitorId: VisitorId, bidId: string): Promise<boolean> {
    const { isFound, work } = await this.prepare(visitorId, bidId);
    if (work) {
      this.runInBackground(visitorId, work);
    }
    return isFound;
  }

  async writeQuickly(visitorId: VisitorId, bidId: string): Promise<FirstDraft | null> {
    const { work } = await this.prepare(visitorId, bidId);
    return work && this.run(visitorId, work, quickly);
  }

  private prepare(
    visitorId: VisitorId,
    bidId: string,
  ): Promise<{ isFound: boolean; work: Work | null }> {
    return this.database.asVisitor(visitorId, async (tx) => {
      await lockVisitor(tx, visitorId);
      const saved = await readBid(tx, visitorId, bidId);
      if (!saved || isBeingWritten(saved) || waitsForPerson(saved)) {
        return { isFound: saved !== null, work: null };
      }
      if (isFirstDraftOpen(saved)) {
        await closeOpenJobs(tx, visitorId, bidId);
      } else if (isExample(saved)) {
        await deleteBid(tx, visitorId, bidId);
        await insertBlankBid(tx, visitorId, { id: bidId, round: saved.round + 1 });
      } else {
        return { isFound: true, work: null };
      }
      const draftId = await startFirstDraft(tx, visitorId, bidId);
      const blank = await readBid(tx, visitorId, bidId);
      return { isFound: true, work: blank && { draftId, saved: blank } };
    });
  }

  private runInBackground(visitorId: VisitorId, work: Work): void {
    const writing = this.run(visitorId, work, (ask) => ask)
      .then(() => undefined)
      .catch((error: unknown) => {
        this.logger.error('The first draft stopped', error instanceof Error ? error.stack : '');
      })
      .finally(() => this.running.delete(writing));
    this.running.add(writing);
  }

  private async run(
    visitorId: VisitorId,
    { draftId, saved }: Work,
    atSpeed: (ask: AskAi) => AskAi,
  ): Promise<FirstDraft> {
    const ask: AskAi = async (task, input) => {
      if (task.name === findUnprovenAnswers.name) {
        await this.database.asVisitor(visitorId, async (tx) => {
          await lockVisitor(tx, visitorId);
          await updateFirstDraft(tx, visitorId, draftId, { state: 'checking', failure: null });
        });
      }
      return this.ai.ask(visitorId, task, input);
    };
    const result = await draftAnswers(isExample(saved) ? atSpeed(ask) : quickly(ask), saved);

    return this.database.asVisitor(visitorId, async (tx) => {
      await lockVisitor(tx, visitorId);
      const now = await readBid(tx, visitorId, saved.id);
      if (now?.firstDraft?.id !== draftId) {
        return { state: 'failed', failure: 'tooLate' };
      }
      const change = await saveResult(tx, visitorId, result, { before: saved, now });
      await updateFirstDraft(tx, visitorId, draftId, change);
      return change;
    });
  }
}

async function saveResult(
  tx: Transaction,
  visitorId: VisitorId,
  result: AnswersResult,
  { before, now }: { before: SavedBid; now: SavedBid },
): Promise<FirstDraft> {
  if (result.kind !== 'written') {
    return { state: 'failed', failure: result.kind };
  }
  if (!isDeepStrictEqual(whatTheAiSaw(before), whatTheAiSaw(now))) {
    return { state: 'failed', failure: 'tooLate' };
  }
  const openIds = new Set(
    now.promises.filter(({ approval }) => approval === null).map(({ id }) => id),
  );
  await saveDrafts(
    tx,
    visitorId,
    result.drafts.filter(({ promiseId }) => openIds.has(promiseId)),
  );
  await insertObjections(
    tx,
    visitorId,
    now.id,
    result.unanswered.filter(({ id }) => openIds.has(id)).map((promise) => toGap(now, promise)),
  );
  return { state: 'done', failure: null };
}

function toGap(saved: SavedBid, promise: SavedPromise): NewObjection {
  const [rule] = answeredRules(saved, promise);
  return {
    promiseId: promise.id,
    reason: 'No company fact answers this question, so I left it empty.',
    quote: rule?.quotes[0]?.text ?? rule?.title ?? promise.title,
    isFixed: false,
  };
}

function isBeingWritten({ firstDraft }: SavedBid): boolean {
  return firstDraft !== null && firstDraft.state !== 'done' && firstDraft.state !== 'failed';
}

function waitsForPerson(saved: SavedBid): boolean {
  return saved.firstDraft?.state === 'done' && isFirstDraftOpen(saved);
}

function whatTheAiSaw({ facts, notice, ruleVersions }: SavedBid) {
  return { facts, noticeId: notice.id, ruleVersions };
}
