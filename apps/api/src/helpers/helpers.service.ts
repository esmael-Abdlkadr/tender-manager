import { isDeepStrictEqual } from 'node:util';
import { Inject, Injectable } from '@nestjs/common';
import type { PlanMove } from '@tender/contract';
import { runCheck, type Value } from '@tender/engine';
import { toPlainText } from '@tender/text';
import { approveAgain } from '../bids/approve-again.js';
import { decideApproval } from '../bids/approval.js';
import { insertOwnFact } from '../bids/bid-facts.js';
import { canAskBuyer } from '../bids/bid-rescue.js';
import { readSources, readTitledSources } from '../bids/bid-sources.js';
import {
  deleteDraft,
  insertApprovals,
  readBid,
  type SavedBid,
  type SavedPromise,
} from '../bids/bids.queries.js';
import type { BidChangeResult } from '../bids/bids.service.js';
import { toBid } from '../bids/saved-bid.js';
import { ENVIRONMENT, type Environment } from '../config/environment.js';
import { Database, type Transaction } from '../db/database.js';
import { EmailsService } from '../emails/emails.service.js';
import { JobsService } from '../jobs/jobs.service.js';
import type { VisitorId } from '../visitors/visitor-id.js';
import { lockVisitor } from '../visitors/visitors.queries.js';
import { askHelpers } from './ask-helpers.js';
import { changeOurFact, findBroken, usesSource } from './change-our-fact.js';
import { fixObjections, type NewQuestion } from './helpers.queries.js';

type PlanResult = { result: BidChangeResult; toWrite: string[] };
type PriceChange = { bidId: string; before: Value; after: Value };
type Change = Extract<PlanMove, { kind: 'change' }>;

const contractStart = 'contract-start';
const priceId = 'price';

@Injectable()
export class HelpersService {
  constructor(
    private readonly database: Database,
    private readonly emails: EmailsService,
    private readonly jobs: JobsService,
    @Inject(ENVIRONMENT) private readonly environment: Environment,
  ) {}

  async usePlan(visitorId: VisitorId, bidId: string, planId: string): Promise<BidChangeResult> {
    const { result, toWrite } = await this.database.asVisitor(
      visitorId,
      async (tx): Promise<PlanResult> => {
        await lockVisitor(tx, visitorId);
        const saved = await readBid(tx, visitorId, bidId);
        if (!saved) {
          return { result: 'notFound', toWrite: [] };
        }
        const bid = toBid(saved);
        const plan = bid.rescue?.plans.find(({ id }) => id === planId);
        if (!plan || bid.isStopped || isWaiting(saved)) {
          return { result: 'tooLate', toWrite: [] };
        }
        return { result: 'saved', toWrite: await this.follow(tx, visitorId, saved, plan.moves) };
      },
    );
    for (const promiseKey of toWrite) {
      await this.jobs.start(visitorId, bidId, promiseKey);
    }
    this.emails.sendWaiting(visitorId);
    return result;
  }

  changePrice(
    visitorId: VisitorId,
    { after, before, bidId }: PriceChange,
  ): Promise<BidChangeResult> {
    return this.database.asVisitor(visitorId, async (tx) => {
      await lockVisitor(tx, visitorId);
      const saved = await readBid(tx, visitorId, bidId);
      const price = saved?.facts.find(({ id }) => id === priceId);
      if (!saved || !price) {
        return 'notFound';
      }
      if (saved.stoppedAt || !isDeepStrictEqual(price.value, before)) {
        return 'tooLate';
      }
      await changeOurFact(tx, visitorId, saved, priceId, after, this.environment.APP_URL);
      await approveAgain(tx, visitorId, bidId, (promise) => usesSource(promise, priceId));
      return 'saved';
    });
  }

  async askLaterStart(
    visitorId: VisitorId,
    bidId: string,
    startsAt: string,
  ): Promise<BidChangeResult> {
    const result = await this.database.asVisitor(visitorId, async (tx) => {
      await lockVisitor(tx, visitorId);
      const saved = await readBid(tx, visitorId, bidId);
      const start = saved && toBid(saved).rules.find(({ id }) => id === contractStart);
      if (!saved || !start) {
        return 'notFound';
      }
      if (saved.stoppedAt || isWaiting(saved) || !canAskBuyer(saved)) {
        return 'tooLate';
      }
      const value: Value = { kind: 'instant', time: startsAt };
      const question = {
        helper: 'buyer',
        sourceId: contractStart,
        title: start.title,
        value,
      } as const;
      await askHelpers(tx, visitorId, saved, [question], this.environment.APP_URL);
      return 'saved';
    });
    this.emails.sendWaiting(visitorId);
    return result;
  }

  async addProof(
    visitorId: VisitorId,
    bidId: string,
    objectionId: string,
    words: string,
  ): Promise<BidChangeResult> {
    const { promiseKey, result } = await this.database.asVisitor(
      visitorId,
      async (tx): Promise<{ result: BidChangeResult; promiseKey?: string }> => {
        await lockVisitor(tx, visitorId);
        const saved = await readBid(tx, visitorId, bidId);
        const objection = saved?.objections.find(({ id }) => id === objectionId);
        const promise = saved?.promises.find(({ id }) => id === objection?.promiseId);
        if (!saved || !objection || !promise) {
          return { result: 'notFound' };
        }
        if (saved.stoppedAt || objection.isFixed) {
          return { result: 'tooLate' };
        }
        const factId = `proof-${promise.key}`;
        const old = saved.facts.find(({ id }) => id === factId);
        await insertOwnFact(tx, visitorId, bidId, {
          id: factId,
          title: `Our proof: ${toPlainText(promise.title, readTitledSources(saved))}`,
          version: (old?.version ?? 0) + 1,
          value: { kind: 'text', text: words },
          isPrivate: false,
        });
        await fixObjections(tx, visitorId, promise.id);
        return { result: 'saved', promiseKey: promise.key };
      },
    );
    if (promiseKey) {
      await this.jobs.start(visitorId, bidId, promiseKey);
    }
    return result;
  }

  private async follow(
    tx: Transaction,
    visitorId: VisitorId,
    saved: SavedBid,
    moves: readonly PlanMove[],
  ): Promise<string[]> {
    const { APP_URL } = this.environment;
    const broken = new Set(findBroken(saved));
    const changes = moves.filter((move) => move.kind === 'change');
    for (const { after, sourceId } of changes.filter(({ by }) => by === 'us')) {
      await changeOurFact(tx, visitorId, saved, sourceId, after, APP_URL);
    }
    await askHelpers(tx, visitorId, saved, changes.flatMap(toNewQuestion), APP_URL);
    await approveAgain(tx, visitorId, saved.id, ({ key }) => broken.has(key));

    const otherWays = moves.flatMap((move) => (move.kind === 'otherWay' ? [move.promiseId] : []));
    const toWrite: string[] = [];
    for (const promise of saved.promises.filter(({ key }) => otherWays.includes(key))) {
      const isApproved = await approveOtherWay(tx, visitorId, saved, promise);
      toWrite.push(...(isApproved ? [] : [promise.key]));
    }
    return toWrite;
  }
}

async function approveOtherWay(
  tx: Transaction,
  visitorId: VisitorId,
  saved: SavedBid,
  promise: SavedPromise,
): Promise<boolean> {
  const { draft } = promise;
  const sources = readSources(saved);
  const usesOtherWay = draft?.checks.some(
    (check) => runCheck(check, sources, saved.notice.publishedAt) === 'excused',
  );
  if (!draft || !usesOtherWay || draft.unproven.length > 0) {
    return false;
  }
  const decision = decideApproval(saved, promise, {
    round: saved.round,
    approvalVersion: promise.approval?.version ?? 0,
    draftAnsweredAt: draft.answeredAt.toISOString(),
    sentence: draft.sentence,
    sourceVersions: draft.sourceVersions,
  });
  if (decision.kind !== 'approved') {
    return false;
  }
  await insertApprovals(tx, visitorId, [
    { ...decision.wording, promiseId: promise.id, version: decision.version },
  ]);
  await deleteDraft(tx, visitorId, promise.id);
  return true;
}

function isWaiting({ questions }: SavedBid): boolean {
  return questions.some(({ isAgreed }) => isAgreed === null);
}

function toNewQuestion({ after, by, sourceId, title }: Change): NewQuestion[] {
  return by === 'us' ? [] : [{ helper: by, sourceId, title, value: after }];
}
