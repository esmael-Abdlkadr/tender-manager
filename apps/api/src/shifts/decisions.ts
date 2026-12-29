import type {
  Bid,
  BidPromise,
  BidSummary,
  HelperQuestion,
  MorningDecision,
  ReadyBid,
} from '@tender/contract';
import {
  findClashes,
  type ProjectStart,
  promiseStatus,
  type Source,
  type Value,
} from '@tender/engine';
import { formatReason, toPlainText } from '@tender/text';
import { canAskBuyer } from '../bids/bid-rescue.js';
import { isExample, toTitledSources } from '../bids/bid-sources.js';
import type { SavedBid } from '../bids/bids.queries.js';
import { toBid } from '../bids/saved-bid.js';
import { saves } from '../bids/shared-rescue.js';
import { planFollowUp } from '../helpers/follow-up.js';
import { toQuestion } from '../helpers/to-question.js';

type OpenBid = { saved: SavedBid; bid: Bid };

const weekMs = 7 * 24 * 3_600_000;
const contractStart = 'contract-start';
const weeksBetweenStarts = 'weeks-between-starts';

export function readDecisions(bids: readonly SavedBid[], now: Date): MorningDecision[] {
  const open = bids
    .filter((saved) => !saved.stoppedAt && (isExample(saved) || saved.notice.closesAt > now))
    .map((saved): OpenBid => ({ saved, bid: toBid(saved) }));
  return [
    ...open.flatMap(decideQuestion),
    ...decideRescues(open),
    ...decideClashes(open),
    ...decideApprovals(open),
    ...open.flatMap(({ bid }) => decideProofs(bid)),
  ];
}

export function summarizeBid(saved: SavedBid): BidSummary {
  const bid = toBid(saved);
  const count = (kind: BidPromise['status']['kind']) =>
    bid.promises.filter(({ status }) => status.kind === kind).length;
  return {
    id: bid.id,
    title: bid.title,
    buyer: bid.buyer,
    closesAt: bid.notice.closesAt,
    startsAt: findStart(bid),
    isExample: bid.isExample,
    isStopped: bid.isStopped,
    isReady: bid.readiness.isReady,
    safeCount: count('safe'),
    brokenCount: count('broken'),
    openCount: count('checkAgain') + count('waitingForApproval'),
  };
}

function decideQuestion({ bid, saved }: OpenBid): MorningDecision[] {
  return saved.questions
    .filter(({ isAgreed }) => isAgreed === null)
    .map((question) => ({
      kind: 'answer',
      ...nameOf(bid),
      question: toQuestion(question),
      lastAnswer: findLastAnswer(saved),
      followUp: planFollowUp(question, saved.notice.closesAt),
    }));
}

function findLastAnswer({ questions }: SavedBid): HelperQuestion | null {
  const last = questions
    .filter(({ isAgreed }) => isAgreed !== null)
    .toSorted((left, right) => answeredAt(right) - answeredAt(left))[0];
  return last ? toQuestion(last) : null;
}

function answeredAt({ answeredAt: at, askedAt, gaveUpAt }: SavedBid['questions'][number]): number {
  return (at ?? gaveUpAt ?? askedAt).getTime();
}

function decideRescues(open: readonly OpenBid[]): MorningDecision[] {
  const broken = open.filter(
    (item) => item.bid.rescue && !isWaiting(item.bid) && !waitsForSharedAnswer(item, open),
  );
  const rescues = broken
    .map((item) => ({ item, plans: findSharedPlans(item, broken) }))
    .toSorted((left, right) => countSaved(right) - countSaved(left));

  const saved = new Set<string>();
  return rescues.flatMap(({ item, plans }): MorningDecision[] => {
    const { bid } = item;
    const [best] = plans;
    if (saved.has(bid.id)) {
      return [];
    }
    for (const { bid: other } of best?.others ?? []) {
      saved.add(other.id);
    }
    const about = {
      ...nameOf(bid),
      problems: readProblems(bid),
      tried: bid.rescue?.tried ?? 0,
      lastAnswer: findLastAnswer(item.saved),
    };
    return best
      ? [
          {
            kind: 'rescue',
            ...about,
            plans: plans.map(({ others, ...plan }) => ({
              ...plan,
              alsoSaves: others.map(({ bid: other }) => other.title),
            })),
          },
        ]
      : [{ kind: 'stop', ...about }];
  });
}

function findSharedPlans({ bid, saved }: OpenBid, broken: readonly OpenBid[]) {
  return (bid.rescue?.plans ?? [])
    .map((plan) => ({
      ...plan,
      others: broken.filter((other) => saves(plan.moves, saved, other.saved)),
    }))
    .toSorted((left, right) => right.others.length - left.others.length);
}

function countSaved({ plans }: { plans: ReturnType<typeof findSharedPlans> }): number {
  return plans[0]?.others.length ?? 0;
}

function waitsForSharedAnswer({ saved }: OpenBid, open: readonly OpenBid[]): boolean {
  return open.some((other) =>
    other.bid.questions
      .filter(({ isAgreed }) => isAgreed === null)
      .some(({ helper, sourceId, title, value }) =>
        saves(
          [{ kind: 'change', by: helper, sourceId, title, before: value, after: value }],
          other.saved,
          saved,
        ),
      ),
  );
}

function decideClashes(open: readonly OpenBid[]): MorningDecision[] {
  const weeks = open.flatMap(({ bid }) => bid.facts).find(({ id }) => id === weeksBetweenStarts);
  if (weeks?.value.kind !== 'number') {
    return [];
  }
  const neededWeeks = weeks.value.amount;
  const starts = open.flatMap(({ bid }): ProjectStart[] => {
    const startsAt = findStart(bid);
    return startsAt ? [{ bidId: bid.id, startsAt }] : [];
  });

  return findClashes(starts, neededWeeks).flatMap(({ first, second, weeks: weeksBetween }) => {
    const [one, other] = [first, second].map(({ bidId }) =>
      open.find(({ bid }) => bid.id === bidId),
    );
    if (!one || !other || [one, other].some(({ bid }) => bid.rescue !== null || isWaiting(bid))) {
      return [];
    }
    const laterStart = new Date(Date.parse(first.startsAt) + neededWeeks * weekMs).toISOString();
    return [
      {
        kind: 'clash',
        first: { ...nameOf(one.bid), startsAt: first.startsAt },
        second: { ...nameOf(other.bid), startsAt: second.startsAt },
        weeks: weeksBetween,
        neededWeeks,
        laterStart,
        canAsk: canAskBuyer(other.saved) && !hasRefused(other.bid, laterStart),
      },
    ];
  });
}

function decideApprovals(open: readonly OpenBid[]): MorningDecision[] {
  const bids = open.flatMap(({ bid }) => findReady(bid));
  return bids.length > 0 ? [{ kind: 'approve', bids }] : [];
}

function findReady(bid: Bid): ReadyBid[] {
  const sources = toTitledSources(bid);
  const now = new Date(bid.notice.publishedAt);
  const doubted = new Set(bid.objections.flatMap((item) => (item.isFixed ? [] : [item.promiseId])));
  const ready = bid.promises.flatMap(({ approvalVersion, draft, id, title }) => {
    const isSafe =
      draft !== null &&
      draft.checks.length > 0 &&
      !doubted.has(id) &&
      draft.unproven.length === 0 &&
      promiseStatus({ wording: draft, isApproved: true }, sources, now).kind === 'safe';
    return isSafe
      ? [
          {
            approval: {
              promiseId: id,
              round: bid.round,
              approvalVersion,
              draftAnsweredAt: draft.answeredAt,
              sentence: draft.sentence,
              sourceVersions: { ...draft.sourceVersions },
            },
            sentence: {
              promise: toPlainText(title, sources),
              text: toPlainText(draft.sentence, sources),
            },
          },
        ]
      : [];
  });
  return ready.length > 0
    ? [
        {
          ...nameOf(bid),
          approvals: ready.map(({ approval }) => approval),
          sentences: ready.map(({ sentence }) => sentence),
        },
      ]
    : [];
}

function decideProofs(bid: Bid): MorningDecision[] {
  const sources = toTitledSources(bid);
  const gaps = bid.objections
    .filter(({ isFixed }) => !isFixed)
    .flatMap(({ id: objectionId, promiseId, reason }) => {
      const promise = bid.promises.find(({ id }) => id === promiseId);
      return promise?.approvalVersion === 0
        ? [{ objectionId, promise: toPlainText(promise.title, sources), reason }]
        : [];
    });
  return gaps.length > 0 ? [{ kind: 'proof', ...nameOf(bid), gaps }] : [];
}

function readProblems(bid: Bid) {
  const sources = toTitledSources(bid);
  return bid.promises
    .filter(({ status }) => status.kind === 'broken')
    .map(({ status, title }) => ({
      promise: toPlainText(title, sources),
      reason: status.reasons.map((reason) => formatReason(reason, sources)).join(' '),
    }));
}

function findStart({ rules }: Pick<Bid, 'rules'>): string | null {
  const start: Pick<Source, 'value'> | undefined = rules.find(({ id }) => id === contractStart);
  return start?.value.kind === 'instant' ? start.value.time : null;
}

function hasRefused({ questions }: Bid, laterStart: string): boolean {
  return questions.some(
    ({ isAgreed, sourceId, value }) =>
      isAgreed === false && sourceId === contractStart && isSameTime(value, laterStart),
  );
}

function isSameTime(value: Value, time: string): boolean {
  return value.kind === 'instant' && Date.parse(value.time) === Date.parse(time);
}

function isWaiting({ questions }: Bid): boolean {
  return questions.some(({ isAgreed }) => isAgreed === null);
}

function nameOf({ buyer, id: bidId, title: tender }: Bid) {
  return { bidId, tender, buyer };
}
