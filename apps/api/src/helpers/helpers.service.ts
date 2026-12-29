import { isDeepStrictEqual } from 'node:util';
import { Inject, Injectable } from '@nestjs/common';
import type { AskedQuestion, Bid, Fact, PlanMove } from '@tender/contract';
import { runCheck, sourcesOfCheck, type Value } from '@tender/engine';
import { toPlainText, writeBuyerRequest, writeTeamRequest } from '@tender/text';
import { approveAgain } from '../bids/approve-again.js';
import { decideApproval } from '../bids/approval.js';
import { insertOwnFact } from '../bids/bid-facts.js';
import { canAskBuyer } from '../bids/bid-rescue.js';
import { currentWording, readSources, readTitledSources } from '../bids/bid-sources.js';
import {
  deleteDraft,
  insertApprovals,
  readBid,
  readOpenBids,
  type SavedBid,
  type SavedPromise,
} from '../bids/bids.queries.js';
import type { BidChangeResult } from '../bids/bids.service.js';
import { toBid } from '../bids/saved-bid.js';
import { saves } from '../bids/shared-rescue.js';
import { CalendarService } from '../calendar/calendar.service.js';
import { listFacts } from '../company/company.queries.js';
import { saveCompanyFact } from '../company/save-fact.js';
import { ENVIRONMENT, type Environment } from '../config/environment.js';
import { Database, type Transaction } from '../db/database.js';
import { insertRequestEmail } from '../emails/emails.queries.js';
import { EmailsService } from '../emails/emails.service.js';
import { insertFileRules } from '../file-rules/file-rules.queries.js';
import { currentRules } from '../guard/changed-rules.js';
import { JobsService } from '../jobs/jobs.service.js';
import type { VisitorId } from '../visitors/visitor-id.js';
import { lockVisitor } from '../visitors/visitors.queries.js';
import {
  findQuestionOwner,
  fixObjections,
  type HelperQuestionRow,
  insertQuestions,
  type NewQuestion,
  saveAnswer,
} from './helpers.queries.js';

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
    private readonly calendar: CalendarService,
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
      await this.changeOurFact(tx, visitorId, saved, priceId, after);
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
      await this.ask(tx, visitorId, saved, [
        { helper: 'buyer', sourceId: contractStart, title: start.title, value },
      ]);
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

  async findAsked(questionId: string): Promise<AskedQuestion | null> {
    const found = await this.findBidOfQuestion(questionId);
    const saved =
      found &&
      (await this.database.asVisitor(found.visitorId, (tx) =>
        readBid(tx, found.visitorId, found.bidId),
      ));
    const question = saved?.questions.find(({ id }) => id === questionId);
    if (!saved || !question) {
      return null;
    }
    const { helper, isAgreed, title, value } = question;
    const bid = toBid(saved);
    return {
      tender: bid.title,
      helper,
      title,
      before: findValueNow(bid, question),
      value,
      isAgreed,
      isOpen: isAgreed === null && !bid.isStopped,
    };
  }

  async answerAsked(questionId: string, isAgreed: boolean): Promise<BidChangeResult> {
    const found = await this.findBidOfQuestion(questionId);
    return found ? this.answer(found.visitorId, found.bidId, questionId, isAgreed) : 'notFound';
  }

  async answer(
    visitorId: VisitorId,
    bidId: string,
    questionId: string,
    isAgreed: boolean,
  ): Promise<BidChangeResult> {
    const result = await this.database.asVisitor(visitorId, async (tx) => {
      await lockVisitor(tx, visitorId);
      const saved = await readBid(tx, visitorId, bidId);
      const isAsked = saved?.questions.some(({ id }) => id === questionId);
      if (!saved || !isAsked) {
        return 'notFound';
      }
      if (saved.stoppedAt) {
        return 'tooLate';
      }
      const question = await saveAnswer(tx, visitorId, questionId, isAgreed);
      if (!question) {
        return 'tooLate';
      }
      if (isAgreed) {
        await this.useAnswer(tx, visitorId, saved, question);
      }
      return 'saved';
    });
    this.calendar.updateInBackground(visitorId);
    this.emails.sendWaiting(visitorId);
    return result;
  }

  private findBidOfQuestion(questionId: string) {
    return this.database.asSystem((tx) => findQuestionOwner(tx, questionId));
  }

  private async follow(
    tx: Transaction,
    visitorId: VisitorId,
    saved: SavedBid,
    moves: readonly PlanMove[],
  ): Promise<string[]> {
    const broken = new Set(findBroken(toBid(saved)));
    const changes = moves.filter((move) => move.kind === 'change');
    for (const { after, sourceId } of changes.filter(({ by }) => by === 'us')) {
      await this.changeOurFact(tx, visitorId, saved, sourceId, after);
    }
    await this.ask(tx, visitorId, saved, changes.flatMap(toQuestion));
    await approveAgain(tx, visitorId, saved.id, ({ key }) => broken.has(key));

    const otherWays = moves.flatMap((move) => (move.kind === 'otherWay' ? [move.promiseId] : []));
    const toWrite: string[] = [];
    for (const promise of saved.promises.filter(({ key }) => otherWays.includes(key))) {
      const isApproved = await approveOtherWay(tx, visitorId, saved, promise);
      toWrite.push(...(isApproved ? [] : [promise.key]));
    }
    return toWrite;
  }

  private async ask(
    tx: Transaction,
    visitorId: VisitorId,
    saved: SavedBid,
    questions: readonly NewQuestion[],
  ): Promise<void> {
    const bid = toBid(saved);
    for (const question of await insertQuestions(tx, visitorId, saved.id, questions)) {
      const { helper, id, title, value } = question;
      const request = {
        tender: bid.title,
        noticeId: bid.notice.id,
        title,
        before: findValueNow(bid, question),
        value,
        answerUrl: new URL(`/answer/${id}`, this.environment.APP_URL).href,
      };
      const text = helper === 'team' ? writeTeamRequest(request) : writeBuyerRequest(request);
      await insertRequestEmail(tx, visitorId, bid.id, helper, text);
    }
  }

  private async useAnswer(
    tx: Transaction,
    visitorId: VisitorId,
    saved: SavedBid,
    question: HelperQuestionRow,
  ): Promise<void> {
    const { helper, id: uploadId, sourceId, value } = question;
    if (helper === 'team') {
      await this.changeOurFact(tx, visitorId, saved, sourceId, value);
    } else {
      const rule = currentRules(saved.ruleVersions).find(({ ruleId }) => ruleId === sourceId);
      if (rule) {
        const answered = { ...rule, value, version: rule.version + 1, noticeId: saved.notice.id };
        const source = { uploadId, fileName: 'the answer of the buyer', isAnswer: true };
        await insertFileRules(tx, visitorId, saved.id, source, [{ ...answered, quotes: [] }]);
      }
    }
    await approveAgain(tx, visitorId, saved.id, (promise) => usesSource(promise, sourceId));
  }

  private async changeOurFact(
    tx: Transaction,
    visitorId: VisitorId,
    saved: SavedBid,
    factId: string,
    value: Value,
  ): Promise<void> {
    if (saved.ownFactIds.includes(factId)) {
      const own = saved.facts.find(({ id }) => id === factId);
      if (own) {
        await insertOwnFact(tx, visitorId, saved.id, withValue(own, value));
      }
      return;
    }
    const fact = (await listFacts(tx, visitorId)).find(({ id }) => id === factId);
    if (fact) {
      const { APP_URL } = this.environment;
      const { title } = fact;
      const move = { kind: 'change', by: 'team', sourceId: factId, title } as const;
      const others = (await readOpenBids(tx, visitorId)).filter((other) =>
        saves([{ ...move, before: fact.value, after: value }], saved, other),
      );
      await saveCompanyFact(tx, visitorId, fact, withValue(fact, value), APP_URL);
      for (const other of others) {
        const broken = new Set(findBroken(toBid(other)));
        await approveAgain(tx, visitorId, other.id, ({ key }) => broken.has(key));
      }
    }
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

function findValueNow({ facts, rules }: Bid, { sourceId }: NewQuestion): Value | null {
  return [...rules, ...facts].find(({ id }) => id === sourceId)?.value ?? null;
}

function findBroken({ promises }: Bid): string[] {
  return promises.filter(({ status }) => status.kind === 'broken').map(({ id }) => id);
}

function usesSource(promise: SavedPromise, sourceId: string): boolean {
  return currentWording(promise).checks.some((check) => sourcesOfCheck(check).includes(sourceId));
}

function isWaiting({ questions }: SavedBid): boolean {
  return questions.some(({ isAgreed }) => isAgreed === null);
}

function toQuestion({ after, by, sourceId, title }: Change): NewQuestion[] {
  return by === 'us' ? [] : [{ helper: by, sourceId, title, value: after }];
}

function withValue(fact: Fact, value: Value): Fact {
  return { ...fact, value, version: fact.version + 1 };
}
