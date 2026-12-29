import { z } from 'zod';
import {
  approvalListSchema,
  helperQuestionSchema,
  proofRequestSchema,
  rescuePlanSchema,
  weakBidSchema,
} from './bids.js';
import { bidDateSchema } from './dates.js';
import { endingContractSchema, watchedContractSchema } from './ending-contracts.js';
import { orderActionSchema } from './orders.js';
import { shiftSchema } from './shifts.js';

const instantSchema = z.iso.datetime({ offset: true });

const bidNameSchema = z.object({ bidId: z.uuid(), tender: z.string(), buyer: z.string() });

const readyBidSchema = bidNameSchema.extend({
  approvals: approvalListSchema,
  sentences: z.array(z.object({ promise: z.string(), text: z.string() })),
});

const projectSchema = bidNameSchema.extend({ startsAt: instantSchema });

const problemSchema = z.object({ promise: z.string(), reason: z.string() });

const followUpSchema = z.object({ kind: z.enum(['askAgain', 'giveUp']), at: instantSchema });

export const decisionSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('plan'),
    shiftId: z.uuid(),
    order: z.string(),
    answer: z.string(),
    actions: z.array(orderActionSchema).min(1),
  }),
  z.object({ kind: z.literal('approve'), bids: z.array(readyBidSchema).min(1) }),
  bidNameSchema.extend({
    kind: z.literal('rescue'),
    problems: z.array(problemSchema),
    tried: z.int().nonnegative(),
    lastAnswer: helperQuestionSchema.nullable(),
    plans: z.array(rescuePlanSchema.extend({ alsoSaves: z.array(z.string()) })).min(1),
  }),
  bidNameSchema.extend({
    kind: z.literal('stop'),
    problems: z.array(problemSchema),
    tried: z.int().nonnegative(),
    lastAnswer: helperQuestionSchema.nullable(),
  }),
  bidNameSchema.extend({
    kind: z.literal('answer'),
    question: helperQuestionSchema,
    lastAnswer: helperQuestionSchema.nullable(),
    followUp: followUpSchema,
  }),
  z.object({
    kind: z.literal('proof'),
    bids: z.array(weakBidSchema).min(1),
    request: proofRequestSchema.nullable(),
  }),
  z.object({
    kind: z.literal('clash'),
    first: projectSchema,
    second: projectSchema,
    weeks: z.int(),
    neededWeeks: z.int(),
    laterStart: instantSchema,
    canAsk: z.boolean(),
  }),
  z.object({ kind: z.literal('greet'), contracts: z.array(endingContractSchema).min(1) }),
]);

export const bidSummarySchema = z.object({
  id: z.uuid(),
  title: z.string(),
  buyer: z.string(),
  closesAt: instantSchema,
  startsAt: instantSchema.nullable(),
  isExample: z.boolean(),
  isStopped: z.boolean(),
  isReady: z.boolean(),
  safeCount: z.int().nonnegative(),
  brokenCount: z.int().nonnegative(),
  openCount: z.int().nonnegative(),
});

export const morningSchema = z.object({
  worksAlone: z.boolean(),
  shift: shiftSchema.nullable(),
  decisions: z.array(decisionSchema),
  bids: z.array(bidSummarySchema),
  watchedContracts: z.array(watchedContractSchema),
  dates: z.array(bidDateSchema),
  hasCalendar: z.boolean(),
  isWriting: z.boolean(),
});

export const workChoiceSchema = z.object({ worksAlone: z.boolean() });

const questionKinds = new Set<MorningDecision['kind']>(['answer', 'proof']);

export function isQuestion({ kind }: MorningDecision): boolean {
  return questionKinds.has(kind);
}

export type MorningDecision = z.infer<typeof decisionSchema>;
export type FollowUp = z.infer<typeof followUpSchema>;
export type ReadyBid = z.infer<typeof readyBidSchema>;
export type BidSummary = z.infer<typeof bidSummarySchema>;
export type Morning = z.infer<typeof morningSchema>;
export type WorkChoice = z.infer<typeof workChoiceSchema>;
