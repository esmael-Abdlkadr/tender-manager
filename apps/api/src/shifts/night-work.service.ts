import { Injectable, Logger } from '@nestjs/common';
import type { Bid, MorningDecision, ShiftAgent } from '@tender/contract';
import type { Value } from '@tender/engine';
import {
  formatBidDate,
  formatCount,
  formatDate,
  formatEndingContract,
  formatMove,
  formatReason,
  formatValue,
  shortenTitle,
  toPlainText,
} from '@tender/text';
import { AiService, type AskAi, quickly } from '../ai/ai.service.js';
import { renewDrafts } from '../bids/approve-again.js';
import { BidStarterService, type StartResult } from '../bids/bid-starter.service.js';
import { isFirstDraftOpen, toTitledSources } from '../bids/bid-sources.js';
import {
  listBidTenders,
  readBid,
  readOpenBids,
  saveDrafts,
  type SavedBid,
} from '../bids/bids.queries.js';
import { BidsService } from '../bids/bids.service.js';
import { toBid } from '../bids/saved-bid.js';
import { CalendarService } from '../calendar/calendar.service.js';
import { Database } from '../db/database.js';
import { FirstDraftService } from '../first-draft/first-draft.service.js';
import { AnswersService } from '../helpers/answers.service.js';
import { insertObjections } from '../helpers/helpers.queries.js';
import { findProofRequest } from '../helpers/proofs.queries.js';
import { ProofsService } from '../helpers/proofs.service.js';
import { findDrafted, findReviewable, reviewBid } from '../review/review-bid.js';
import { chooseTenders, toChoiceInput } from '../scout/choose-tenders.js';
import type { FoundTenderRow } from '../scout/found-tender.js';
import type { Judgement } from '../scout/judge-tender.js';
import { ScoutService, type ScoutWork } from '../scout/scout.service.js';
import {
  EndingContractsService,
  type EndingOffer,
} from '../ending-contracts/ending-contracts.service.js';
import { decideGreetings, toEndingContract } from '../ending-contracts/to-shown.js';
import type { VisitorId } from '../visitors/visitor-id.js';
import { lockVisitor } from '../visitors/visitors.queries.js';
import { comparePrice, describePastWinners, hasEnough } from '../winners/past-winners.js';
import { WinnersService } from '../winners/winners.service.js';
import { ProofWriterService } from '../writer/proof-writer.service.js';
import { WriterService } from '../writer/writer.service.js';
import { readDecisions } from './decisions.js';
import type { NewStep } from './shifts.queries.js';

export type AddStep = (step: NewStep) => Promise<void>;

type Worker = { visitorId: VisitorId; addStep: AddStep };
type Candidate = ScoutWork['tenders'][number];
type ChosenWork = Candidate & { kind: string };
type StartedWork = { bidId: string; kind: string; price: Value };

const bidsPerNight = 3;
const offersPerNight = 3;
const shortestTime = 3 * 24 * 3_600_000;

@Injectable()
export class NightWorkService {
  private readonly logger = new Logger(NightWorkService.name);

  constructor(
    private readonly database: Database,
    private readonly ai: AiService,
    private readonly scout: ScoutService,
    private readonly winners: WinnersService,
    private readonly bids: BidsService,
    private readonly starter: BidStarterService,
    private readonly firstDraft: FirstDraftService,
    private readonly writer: WriterService,
    private readonly proofWriter: ProofWriterService,
    private readonly calendar: CalendarService,
    private readonly answers: AnswersService,
    private readonly proofs: ProofsService,
    private readonly endingContracts: EndingContractsService,
  ) {}

  async run(visitorId: VisitorId, addStep: AddStep): Promise<MorningDecision[]> {
    const worker: Worker = { visitorId, addStep };
    await this.followUp(worker);
    await this.tellPosted(worker);
    await this.startBids(worker);
    const bidIds = await this.listOpenBidIds(visitorId);
    for (const bidId of bidIds) {
      await this.useNewNotice(worker, bidId);
    }
    const decisions = await this.finish(visitorId, addStep, bidIds);
    return [...decisions, ...(await this.lookAhead(worker))];
  }

  async finish(
    visitorId: VisitorId,
    addStep: AddStep,
    bidIds: readonly string[],
  ): Promise<MorningDecision[]> {
    const worker: Worker = { visitorId, addStep };
    for (const bidId of bidIds) {
      await this.renewDrafts(worker, bidId);
      await this.writeBid(worker, bidId);
      await this.attackBid(worker, bidId);
      await this.checkBid(worker, bidId);
    }
    await this.saveDates(worker);
    return this.compareBids(worker);
  }

  private async followUp({ addStep, visitorId }: Worker): Promise<void> {
    const steps = await this.answers.followUp(visitorId);
    for (const step of [...steps, ...(await this.proofs.followUp(visitorId))]) {
      await addStep(step);
    }
  }

  private async tellPosted({ addStep, visitorId }: Worker): Promise<void> {
    for (const { contract, tender } of await this.endingContracts.notePosted(visitorId)) {
      await addStep({
        agent: 'finder',
        words: `The job that we waited for is open now: ${shortenTitle(tender.title)}`,
        detail: `${contract.buyer} posted the tender. It closes on ${formatDate(tender.closesAt.toISOString())}.`,
      });
    }
  }

  private async lookAhead({ addStep, visitorId }: Worker): Promise<MorningDecision[]> {
    const waiting = decideGreetings(await this.endingContracts.list(visitorId));
    if (waiting.length > 0) {
      return waiting;
    }
    const offer = await this.endingContracts.offerNew(visitorId, offersPerNight);
    await addStep({ agent: 'researcher', ...describeOffers(offer) });
    return decideGreetings(await this.endingContracts.list(visitorId));
  }

  private async startBids(worker: Worker): Promise<void> {
    const { addStep, visitorId } = worker;
    const { goal, openCount, tenders } = await this.scout.listWork(visitorId);
    const known = await this.database.asVisitor(visitorId, (tx) => listBidTenders(tx, visitorId));
    const knownIds = new Set(known.map(({ tenderId }) => tenderId));
    const candidates = tenders.filter(({ found }) => !knownIds.has(found.id));
    await addStep({
      agent: 'finder',
      words: `I looked at ${formatCount(openCount, 'open tender')}`,
      detail: `${candidates.length} of them fit your price and have no bid yet.`,
    });
    if (candidates.length === 0) {
      return;
    }

    const chosen = await this.chooseWork(worker, goal.about, candidates);
    const started: StartedWork[] = [];
    for (const { found, kind } of chosen) {
      if (started.length === bidsPerNight) {
        break;
      }
      const result = await this.startBid(visitorId, found);
      if (result?.kind === 'started') {
        started.push({ bidId: result.bidId, kind, price: result.price });
      }
      await addStep(describeStart(found, result));
    }
    await this.studyWinners(worker, started);
  }

  private async studyWinners({ addStep }: Worker, started: readonly StartedWork[]): Promise<void> {
    const studies = await Promise.all(
      started.map(async (work) => ({ ...work, winners: await this.winners.find(work.kind) })),
    );
    for (const { bidId, kind, price, winners } of studies) {
      if (winners && hasEnough(winners) && price.kind === 'money') {
        await addStep({
          agent: 'researcher',
          bidId,
          words: `Who won jobs like “${kind}” before?`,
          detail: [...describePastWinners(winners), comparePrice(winners, price)].join('\n'),
        });
      }
      if (!winners) {
        await addStep({
          agent: 'researcher',
          bidId,
          words: `I could not look up who won jobs like “${kind}” before`,
          detail: 'The public site did not answer. Ask me again later.',
        });
      }
    }
  }

  private async chooseWork(
    { addStep, visitorId }: Worker,
    about: string,
    candidates: readonly Candidate[],
  ): Promise<ChosenWork[]> {
    const input = toChoiceInput(
      about,
      candidates.map(({ found }) => found),
    );
    const reading = await this.ai.ask(visitorId, chooseTenders, input);
    if (reading.kind !== 'answered') {
      await addStep({
        agent: 'finder',
        words: 'I could not choose new tenders',
        detail: 'The AI did not answer. I try again next time.',
      });
      return [];
    }
    const choices = new Map(reading.answer.choices.map((choice) => [choice.tenderId, choice]));
    const isLate = ({ closesAt }: FoundTenderRow) => closesAt.getTime() < Date.now() + shortestTime;

    const ours: ChosenWork[] = [];
    const refused: string[] = [];
    for (const { found, judged } of candidates) {
      const { isOurWork = false, kind = '', reason = '' } = choices.get(found.id) ?? {};
      const problem = isLate(found)
        ? `It closes on ${formatDate(judged.closesAt)}. That is too soon for a good bid.`
        : findBlocker(judged);
      if (isOurWork && !problem) {
        ours.push({ found, judged, kind });
      } else {
        refused.push(`${shortenTitle(found.title)}: ${isOurWork ? problem : reason}`);
      }
    }
    if (refused.length > 0) {
      await addStep({
        agent: 'finder',
        words: `I said no to ${formatCount(refused.length, 'tender')}`,
        detail: refused.join('\n'),
      });
    }
    return ours.toSorted(
      (left, right) =>
        countProblems(left.judged) - countProblems(right.judged) ||
        readPence(right.found) - readPence(left.found),
    );
  }

  private async startBid(visitorId: VisitorId, found: FoundTenderRow): Promise<StartResult | null> {
    try {
      return await this.starter.start(visitorId, found);
    } catch (error) {
      this.logger.warn(`The bid for ${found.id} did not start: ${String(error)}`);
      return null;
    }
  }

  private async useNewNotice({ addStep, visitorId }: Worker, bidId: string): Promise<void> {
    const bid = await this.bids.find(visitorId, bidId);
    const newer = bid?.watch.newerNotice;
    if (bid && newer?.isRead) {
      const result = await this.bids.useNotice(visitorId, bidId, newer.id);
      if (result === 'saved') {
        await addStep({
          agent: 'guard',
          bidId,
          words: `The buyer changed the rules: ${shortenTitle(bid.title)}`,
          detail: 'I moved our bid to the new notice and checked every promise again.',
        });
      }
    }
  }

  private renewDrafts({ visitorId }: Worker, bidId: string): Promise<void> {
    return this.database.asVisitor(visitorId, async (tx) => {
      await lockVisitor(tx, visitorId);
      const saved = await readBid(tx, visitorId, bidId);
      if (saved) {
        await renewDrafts(tx, visitorId, saved);
      }
    });
  }

  private async writeBid({ addStep, visitorId }: Worker, bidId: string): Promise<void> {
    const saved = await this.read(visitorId, bidId);
    if (!saved) {
      return;
    }
    const title = shortenTitle(saved.tender.title);
    await this.writeFromProofs({ addStep, visitorId }, saved);
    if (!isFirstDraftOpen(saved)) {
      await this.writeMissing({ addStep, visitorId }, toBid(saved));
      return;
    }
    const draft = await this.firstDraft.writeQuickly(visitorId, bidId);
    if (!draft) {
      return;
    }
    const written = await this.read(visitorId, bidId);
    await addStep(
      written && draft.state === 'done'
        ? {
            agent: 'writer',
            bidId,
            words: `I wrote ${formatCount(findDrafted(written).length, 'answer')}: ${title}`,
            detail: describeDrafts(written),
          }
        : {
            agent: 'writer',
            bidId,
            words: `I could not write the answers: ${title}`,
            detail: 'The AI did not answer. I try again next time.',
          },
    );
  }

  private async writeFromProofs({ addStep, visitorId }: Worker, saved: SavedBid): Promise<void> {
    const { written } = await this.proofWriter.write(visitorId, saved.id);
    if (written > 0) {
      await addStep({
        agent: 'writer',
        bidId: saved.id,
        words: `I wrote ${formatCount(written, 'answer')} with the new proofs: ${shortenTitle(saved.tender.title)}`,
        detail: null,
      });
    }
  }

  private async writeMissing({ addStep, visitorId }: Worker, bid: Bid): Promise<void> {
    const otherWays = new Set(
      bid.rescue?.plans.flatMap(({ moves }) =>
        moves.flatMap((move) => (move.kind === 'otherWay' ? [move.promiseId] : [])),
      ),
    );
    const keys = new Set(
      bid.promises
        .filter(
          ({ draft, id, status }) => !draft && (status.kind === 'checkAgain' || otherWays.has(id)),
        )
        .map(({ id }) => id),
    );
    const saved = await this.read(visitorId, bid.id);
    const toWrite = saved?.promises.filter(({ key }) => keys.has(key)) ?? [];
    let written = 0;
    for (const { id: promiseId } of toWrite) {
      const address = { bidId: bid.id, promiseId };
      const { kind } = await this.writer.write(visitorId, address, ignoreStep, quickly);
      written += kind === 'saved' ? 1 : 0;
    }
    if (written > 0) {
      await addStep({
        agent: 'writer',
        bidId: bid.id,
        words: `I wrote ${formatCount(written, 'new sentence')}: ${shortenTitle(bid.title)}`,
        detail: 'The old ones did not fit the new rules.',
      });
    }
  }

  private async attackBid({ addStep, visitorId }: Worker, bidId: string): Promise<void> {
    const saved = await this.read(visitorId, bidId);
    if (!saved || findReviewable(saved).length === 0 || isReviewed(saved)) {
      return;
    }
    const title = shortenTitle(saved.tender.title);
    const ask: AskAi = (task, input) => this.ai.ask(visitorId, task, input);
    const review = await reviewBid(quickly(ask), saved);
    if (review.kind !== 'reviewed') {
      return;
    }
    const { drafts, objections } = review;
    await this.database.asVisitor(visitorId, async (tx) => {
      await lockVisitor(tx, visitorId);
      const now = await readBid(tx, visitorId, bidId);
      const openIds = new Set(now ? findDrafted(now).map(({ id }) => id) : []);
      await insertObjections(
        tx,
        visitorId,
        bidId,
        now ? objections.filter(({ promiseId }) => openIds.has(promiseId)) : [],
      );
      await saveDrafts(
        tx,
        visitorId,
        drafts.filter(({ promiseId }) => openIds.has(promiseId)),
      );
    });

    await addStep({
      agent: 'buyer',
      bidId,
      words: `I read our bid like the buyer: ${title}`,
      detail:
        objections.length === 0
          ? 'I found no reason to say no.'
          : objections.map(({ reason }) => reason).join('\n'),
    });
    if (drafts.length > 0) {
      const open = objections.filter(({ isFixed }) => !isFixed).length;
      await addStep({
        agent: 'writer',
        bidId,
        words: `I made ${formatCount(drafts.length, 'weak answer')} better: ${title}`,
        detail: open > 0 ? `${formatCount(open, 'point')} needs a proof from you.` : null,
      });
    }
  }

  private async checkBid({ addStep, visitorId }: Worker, bidId: string): Promise<void> {
    const saved = await this.read(visitorId, bidId);
    if (!saved) {
      return;
    }
    const bid = toBid(saved);
    const title = shortenTitle(bid.title);
    const sources = toTitledSources(bid);
    const broken = bid.promises.filter(({ status }) => status.kind === 'broken');
    await addStep({
      agent: 'guard',
      bidId,
      words: `I checked ${formatCount(bid.promises.length, 'promise')}: ${title}`,
      detail:
        broken.length === 0
          ? 'None of them is broken.'
          : broken
              .map(({ status, title: promise }) =>
                [
                  `Broken: ${toPlainText(promise, sources)}.`,
                  ...status.reasons.map((reason) => formatReason(reason, sources)),
                ].join(' '),
              )
              .join('\n'),
    });
    if (bid.questions.some(({ isAgreed }) => isAgreed === null)) {
      await addStep({
        agent: 'rescuer',
        bidId,
        words: `We wait for an answer: ${title}`,
        detail: 'I look at it again every night.',
      });
      return;
    }
    if (bid.rescue) {
      const [best] = bid.rescue.plans;
      await addStep({
        agent: 'rescuer',
        bidId,
        words: `I tried ${formatCount(bid.rescue.tried, 'way')} to save it: ${title}`,
        detail: best
          ? `${bid.rescue.plans.length} of them work. ${best.moves.map(formatMove).join('. ')}.`
          : 'No way works. I think we should stop this bid.',
      });
    }
  }

  private async saveDates({ addStep, visitorId }: Worker): Promise<void> {
    const [next, ...others] = await this.calendar.update(visitorId);
    if (next) {
      await addStep({
        agent: 'guard',
        words: `I put ${formatCount(others.length + 1, 'date')} in your Google Calendar`,
        detail: `The next one is on ${formatDate(next.at)}. ${formatBidDate({ ...next, tender: shortenTitle(next.tender) })}.`,
      });
    }
  }

  private async compareBids({ addStep, visitorId }: Worker): Promise<MorningDecision[]> {
    const { bids, request } = await this.database.asVisitor(visitorId, async (tx) => ({
      bids: await readOpenBids(tx, visitorId),
      request: await findProofRequest(tx, visitorId),
    }));
    const decisions = readDecisions(bids, request, new Date());
    for (const decision of decisions) {
      if (decision.kind === 'clash') {
        const { first, neededWeeks, second } = decision;
        await addStep({
          agent: 'guard',
          bidId: second.bidId,
          words: 'If we win both, the team has two starts at the same time',
          detail: `${shortenTitle(first.tender)} starts on ${formatDate(first.startsAt)}, and ${shortenTitle(second.tender)} on ${formatDate(second.startsAt)}. Our team needs ${formatCount(neededWeeks, 'week')} between them.`,
        });
      }
    }
    return decisions;
  }

  private async listOpenBidIds(visitorId: VisitorId): Promise<string[]> {
    const bids = await this.database.asVisitor(visitorId, (tx) => readOpenBids(tx, visitorId));
    return bids.map(({ id }) => id);
  }

  private read(visitorId: VisitorId, bidId: string) {
    return this.database.asVisitor(visitorId, (tx) => readBid(tx, visitorId, bidId));
  }
}

function describeOffers(offer: EndingOffer) {
  if (offer.kind === 'noAnswer') {
    const who = offer.from === 'site' ? 'The public site' : 'The AI';
    return {
      words: 'I could not look for contracts that end soon',
      detail: `${who} did not answer. I try again next time.`,
    };
  }
  const { notes, offered } = offer;
  return offered.length === 0
    ? {
        words: 'I looked for contracts that end soon',
        detail: ['I found no new one that fits us.', ...notes].join('\n'),
      }
    : {
        words: `${formatCount(offered.length, 'contract')} for our kind of work will end soon`,
        detail: [
          ...offered.map(toEndingContract).map(formatEndingContract),
          'I found no open tender for them yet.',
          ...notes,
        ].join('\n'),
      };
}

function countProblems({ rules }: Judgement): number {
  return rules.filter(({ result }) => result === 'path').length;
}

function readPence({ value }: FoundTenderRow): number {
  return value?.kind === 'money' ? value.pence : 0;
}

function isReviewed(saved: SavedBid): boolean {
  const drafted = new Set(findDrafted(saved).map(({ id }) => id));
  return saved.objections.some(({ promiseId }) => drafted.has(promiseId));
}

function describeDrafts({ objections, promises }: SavedBid): string {
  const unproven = promises.flatMap(({ draft }) => draft?.unproven ?? []);
  const gaps = objections.filter(({ isFixed }) => !isFixed).length;
  return [
    unproven.length === 0
      ? 'Every claim has a company fact behind it.'
      : `No proof yet for: ${unproven.map((words) => `“${words}”`).join(', ')}.`,
    ...(gaps === 0
      ? []
      : [`I left ${formatCount(gaps, 'question')} empty, because no company fact answers it.`]),
  ].join(' ');
}

function findBlocker({ decision, rules }: Judgement): string | null {
  if (decision !== 'doNotBid') {
    return null;
  }
  const blocker = rules.find(({ result }) => result === 'notMet');
  return [blocker?.requirement, blocker?.advice].filter(Boolean).join(' ');
}

function describeStart(found: FoundTenderRow, result: StartResult | null): NewStep {
  const agent: ShiftAgent = 'finder';
  const title = shortenTitle(found.title);
  switch (result?.kind) {
    case 'started':
      return {
        agent,
        bidId: result.bidId,
        words: `I started a bid: ${title}`,
        detail: `${found.buyer}. It closes on ${formatDate(found.closesAt.toISOString())}. I set our price to ${formatValue(result.price)}, the most that the rules allow.`,
      };
    case 'manyParts':
      return {
        agent,
        words: `You must choose: ${title}`,
        detail: `This tender has ${result.count} parts. I cannot choose a part for you.`,
      };
    case 'noLimits':
      return {
        agent,
        words: `You must look at it: ${title}`,
        detail: 'The notice does not say the price or the first day.',
      };
    case 'exists':
    case undefined:
      return {
        agent,
        words: `I could not start a bid: ${title}`,
        detail: 'The tender site did not answer. I try again next time.',
      };
  }
}

function ignoreStep(): Promise<void> {
  return Promise.resolve();
}
