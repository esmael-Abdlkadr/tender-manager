import { Inject, Injectable } from '@nestjs/common';
import {
  type AnswerReading,
  type AskedQuestion,
  type Bid,
  type HelperAnswer,
  isPossibleFact,
  type PlanMove,
} from '@tender/contract';
import type { Value } from '@tender/engine';
import { formatAnswer, formatValue, writeTeamReminder } from '@tender/text';
import { type AiFailure, AiService } from '../ai/ai.service.js';
import { approveAgain } from '../bids/approve-again.js';
import { readBid, readOpenBids, type SavedBid } from '../bids/bids.queries.js';
import type { BidChangeResult } from '../bids/bids.service.js';
import { toBid } from '../bids/saved-bid.js';
import { CalendarService } from '../calendar/calendar.service.js';
import { ENVIRONMENT, type Environment } from '../config/environment.js';
import { Database, type Transaction } from '../db/database.js';
import { insertRequestEmail } from '../emails/emails.queries.js';
import { EmailsService } from '../emails/emails.service.js';
import { insertFileRules } from '../file-rules/file-rules.queries.js';
import { currentRules } from '../guard/changed-rules.js';
import { insertStepsOfLastShift, type NewStep } from '../shifts/shifts.queries.js';
import type { VisitorId } from '../visitors/visitor-id.js';
import { lockVisitor } from '../visitors/visitors.queries.js';
import { askHelpers, findValueNow, toRequest } from './ask-helpers.js';
import { changeOurFact, usesSource } from './change-our-fact.js';
import { describeAnswer, describeNextWay } from './describe-answer.js';
import { planFollowUp } from './follow-up.js';
import {
  findQuestionOwner,
  giveUpQuestion,
  type HelperQuestionRow,
  type NewQuestion,
  saveAnswer,
  saveReminder,
} from './helpers.queries.js';
import { readAnswer, readOffer } from './read-answer.js';
import { toQuestion } from './to-question.js';

type AskedInBid = { visitorId: VisitorId; saved: SavedBid; question: HelperQuestionRow };

export type AnswerResult = BidChangeResult | 'impossible';
export type ReadingResult =
  { kind: 'read'; reading: AnswerReading } | { kind: 'notFound' } | { kind: 'tooLate' } | AiFailure;

@Injectable()
export class AnswersService {
  constructor(
    private readonly database: Database,
    private readonly ai: AiService,
    private readonly emails: EmailsService,
    private readonly calendar: CalendarService,
    @Inject(ENVIRONMENT) private readonly environment: Environment,
  ) {}

  async findAsked(questionId: string): Promise<AskedQuestion | null> {
    const asked = await this.findQuestion(questionId);
    if (!asked) {
      return null;
    }
    const { question, saved } = asked;
    const bid = toBid(saved);
    const { helper, isAgreed, offer, sourceId, title, value } = question;
    return {
      tender: bid.title,
      helper,
      title,
      before: findValueNow(bid, sourceId),
      value,
      isAgreed: question.gaveUpAt ? null : isAgreed,
      offer,
      isOpen: isAgreed === null && !bid.isStopped,
    };
  }

  async read(questionId: string, words: string): Promise<ReadingResult> {
    const asked = await this.findQuestion(questionId);
    if (!asked) {
      return { kind: 'notFound' };
    }
    const { question, saved, visitorId } = asked;
    if (saved.stoppedAt || question.isAgreed !== null) {
      return { kind: 'tooLate' };
    }
    const { sourceId, title, value } = question;
    const now = findValueNow(toBid(saved), sourceId);
    const result = await this.ai.askPrivately(visitorId, readAnswer(sourceId, value.kind), {
      question: {
        title,
        now: now ? formatValue(now) : 'not known',
        wanted: formatValue(value),
      },
      answer: words,
    });
    if (result.kind !== 'answered') {
      return result;
    }
    const { kind, value: offered } = result.answer;
    const offer = readOffer(sourceId, value.kind, offered);
    if (kind !== 'offer' || !offer) {
      return { kind: 'read', reading: { kind: kind === 'offer' ? 'unclear' : kind } };
    }
    return {
      kind: 'read',
      reading: isSameValue(offer, value) ? { kind: 'yes' } : { kind: 'offer', value: offer },
    };
  }

  async answerAsked(questionId: string, answer: HelperAnswer): Promise<AnswerResult> {
    const owner = await this.findOwner(questionId);
    return owner ? this.answer(owner.visitorId, owner.bidId, questionId, answer) : 'notFound';
  }

  async answer(
    visitorId: VisitorId,
    bidId: string,
    questionId: string,
    answer: HelperAnswer,
  ): Promise<AnswerResult> {
    const result = await this.database.asVisitor(visitorId, async (tx): Promise<AnswerResult> => {
      await lockVisitor(tx, visitorId);
      const saved = await readBid(tx, visitorId, bidId);
      const asked = saved?.questions.find(({ id }) => id === questionId);
      if (!saved || !asked) {
        return 'notFound';
      }
      if (answer.offer && !canOffer(asked, answer.offer)) {
        return 'impossible';
      }
      const question = saved.stoppedAt ? null : await saveAnswer(tx, visitorId, questionId, answer);
      if (!question) {
        return 'tooLate';
      }
      const value = question.isAgreed ? question.value : question.offer;
      if (value) {
        await this.useValue(tx, visitorId, saved, question, value);
      }
      const steps = await this.findNextWay(tx, visitorId, bidId, question);
      await insertStepsOfLastShift(tx, visitorId, steps);
      return 'saved';
    });
    this.calendar.updateInBackground(visitorId);
    this.emails.sendWaiting(visitorId);
    return result;
  }

  async followUp(visitorId: VisitorId): Promise<NewStep[]> {
    const steps = await this.database.asVisitor(visitorId, async (tx) => {
      await lockVisitor(tx, visitorId);
      const now = new Date();
      const done: NewStep[] = [];
      for (const saved of await readOpenBids(tx, visitorId)) {
        const { closesAt } = saved.notice;
        const waiting = saved.questions.filter(({ isAgreed }) => isAgreed === null);
        for (const question of closesAt > now ? waiting : []) {
          const { at, kind } = planFollowUp(question, closesAt);
          if (Date.parse(at) <= now.getTime()) {
            done.push(
              ...(kind === 'askAgain'
                ? await this.askAgain(tx, visitorId, saved, question)
                : await this.stopWaiting(tx, visitorId, saved.id, question)),
            );
          }
        }
      }
      return done;
    });
    this.emails.sendWaiting(visitorId);
    return steps;
  }

  private async askAgain(
    tx: Transaction,
    visitorId: VisitorId,
    saved: SavedBid,
    question: HelperQuestionRow,
  ): Promise<NewStep[]> {
    const bid = toBid(saved);
    const { askedAt, helper, id, title, value } = question;
    await saveReminder(tx, visitorId, id);
    await insertRequestEmail(
      tx,
      visitorId,
      bid.id,
      helper,
      writeTeamReminder({
        ...toRequest(bid, question, this.environment.APP_URL),
        askedAt: askedAt.toISOString(),
      }),
    );
    return [
      {
        agent: 'rescuer',
        bidId: bid.id,
        words: `I asked our team again: ${title}`,
        detail: `I have no answer yet. Is ${formatValue(value)} possible?`,
      },
    ];
  }

  private async stopWaiting(
    tx: Transaction,
    visitorId: VisitorId,
    bidId: string,
    { id }: HelperQuestionRow,
  ): Promise<NewStep[]> {
    const question = await giveUpQuestion(tx, visitorId, id);
    return question ? this.findNextWay(tx, visitorId, bidId, question) : [];
  }

  private async findNextWay(
    tx: Transaction,
    visitorId: VisitorId,
    bidId: string,
    answered: HelperQuestionRow,
  ): Promise<NewStep[]> {
    const saved = await readBid(tx, visitorId, bidId);
    if (!saved) {
      return [];
    }
    const bid = toBid(saved);
    const answer = describeAnswer(bid, answered);
    if (saved.questions.some(({ isAgreed }) => isAgreed === null)) {
      return [answer];
    }
    const questions = askOnlyTeam(bid);
    const because = answered.helper === 'buyer' ? formatAnswer(toQuestion(answered)) : null;
    await askHelpers(tx, visitorId, saved, questions, this.environment.APP_URL, because);
    return [answer, describeNextWay(bid, questions)];
  }

  private async useValue(
    tx: Transaction,
    visitorId: VisitorId,
    saved: SavedBid,
    { helper, id: uploadId, sourceId }: HelperQuestionRow,
    value: Value,
  ): Promise<void> {
    if (helper === 'team') {
      await changeOurFact(tx, visitorId, saved, sourceId, value, this.environment.APP_URL);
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

  private findOwner(questionId: string) {
    return this.database.asSystem((tx) => findQuestionOwner(tx, questionId));
  }

  private async findQuestion(questionId: string): Promise<AskedInBid | null> {
    const owner = await this.findOwner(questionId);
    if (!owner) {
      return null;
    }
    const { bidId, visitorId } = owner;
    const saved = await this.database.asVisitor(visitorId, (tx) => readBid(tx, visitorId, bidId));
    const question = saved?.questions.find(({ id }) => id === questionId);
    return saved && question ? { visitorId, saved, question } : null;
  }
}

function askOnlyTeam({ rescue }: Bid): NewQuestion[] {
  const moves = rescue?.plans[0]?.moves ?? [];
  return moves.every(isForTeam)
    ? moves.map(({ after, sourceId, title }) => ({ helper: 'team', sourceId, title, value: after }))
    : [];
}

function isForTeam(move: PlanMove): move is Extract<PlanMove, { kind: 'change' }> {
  return move.kind === 'change' && move.by === 'team';
}

function canOffer({ sourceId, value }: HelperQuestionRow, offer: Value): boolean {
  return offer.kind === value.kind && isPossibleFact(sourceId, offer);
}

function isSameValue(left: Value, right: Value): boolean {
  return formatValue(left) === formatValue(right);
}
