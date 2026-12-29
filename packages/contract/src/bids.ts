import type {
  BidReadiness,
  Check,
  Helper,
  Limit,
  PromiseStatus,
  Reason,
  SectionChange,
  Value,
  Wording,
} from '@tender/engine';
import { z } from 'zod';
import { firstDraftSchema, jobSchema } from './jobs.js';

const instantSchema = z.iso.datetime({ offset: true });
const versionSchema = z.int().positive();
const writtenTextSchema = z
  .string()
  .trim()
  .min(1)
  .refine(
    (text) => text.isWellFormed() && !text.includes('\0'),
    'This text has a broken character',
  );
const operatorSchema = z.enum(['above', 'atLeast', 'atMost']);

export const valueSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('money'), pence: z.int() }),
  z.object({ kind: z.literal('instant'), time: instantSchema }),
  z.object({ kind: z.literal('number'), amount: z.number() }),
  z.object({ kind: z.literal('text'), text: writtenTextSchema.max(500) }),
]) satisfies z.ZodType<Value>;

const checkSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('comparison'),
    left: z.string(),
    operator: operatorSchema,
    right: z.union([z.string(), valueSchema]),
    times: z.number(),
    isExcused: z.boolean(),
  }),
  z.object({ kind: z.literal('deadline'), deadline: z.string() }),
]) satisfies z.ZodType<Check>;

const reasonSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('checkFailed'), check: checkSchema }),
  z.object({ kind: z.literal('cannotCompare'), check: checkSchema }),
  z.object({ kind: z.literal('sourceMissing'), sourceId: z.string() }),
  z.object({ kind: z.literal('sourceChanged'), sourceId: z.string() }),
  z.object({ kind: z.literal('limitNotChecked'), sourceId: z.string() }),
  z.object({ kind: z.literal('numberWithoutSource'), number: z.string() }),
  z.object({ kind: z.literal('privateSource'), sourceId: z.string() }),
  z.object({ kind: z.literal('notApproved') }),
  z.object({ kind: z.literal('sourceUnchanged'), sourceId: z.string() }),
]) satisfies z.ZodType<Reason>;

export const promiseStatusSchema = z.object({
  kind: z.enum(['broken', 'checkAgain', 'waitingForApproval', 'safe']),
  reasons: z.array(reasonSchema).readonly(),
}) satisfies z.ZodType<PromiseStatus>;

const sourceVersionsSchema = z.record(z.string(), versionSchema);

const wordingSchema = z.object({
  sentence: z.string(),
  checks: z.array(checkSchema).readonly(),
  sourceVersions: sourceVersionsSchema,
}) satisfies z.ZodType<Wording>;

export const limitSchema = z.object({
  subject: z.string(),
  operator: operatorSchema,
  amount: z.number(),
}) satisfies z.ZodType<Limit>;

const passageSchema = z.object({ sectionId: z.string(), text: z.string() });

const quoteSchema = passageSchema.extend({ limit: limitSchema.nullable() });

const sourceSchema = z.object({
  id: z.string(),
  title: z.string(),
  version: versionSchema,
  value: valueSchema,
});

export const factSchema = sourceSchema.extend({ isPrivate: z.boolean() });

export const ruleSchema = sourceSchema.extend({
  quotes: z.array(quoteSchema).readonly(),
  otherWay: passageSchema.nullable(),
  before: valueSchema.nullable(),
});

export const promiseSchema = z.object({
  id: z.string(),
  title: z.string(),
  question: z.string().nullable(),
  status: promiseStatusSchema,
  approvalVersion: z.int().nonnegative(),
  wording: wordingSchema,
  job: jobSchema.nullable(),
  draft: wordingSchema
    .extend({
      meaning: z.string(),
      unproven: z.array(z.string()).readonly(),
      model: z.string(),
      answeredAt: instantSchema,
      isSavedAnswer: z.boolean(),
    })
    .nullable(),
});

const helperSchema = z.enum(['us', 'team', 'buyer']) satisfies z.ZodType<Helper>;

export const planMoveSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('change'),
    by: helperSchema,
    sourceId: z.string(),
    title: z.string(),
    before: valueSchema,
    after: valueSchema,
  }),
  z.object({
    kind: z.literal('otherWay'),
    promiseId: z.string(),
    ruleId: z.string(),
    title: z.string(),
    words: z.string(),
  }),
]);

export const rescuePlanSchema = z.object({
  id: z.string(),
  moves: z.array(planMoveSchema).min(1),
});

export const rescueSchema = z.object({
  tried: z.int().nonnegative(),
  plans: z.array(rescuePlanSchema),
});

export const helperQuestionSchema = z.object({
  id: z.uuid(),
  helper: helperSchema.exclude(['us']),
  sourceId: z.string(),
  title: z.string(),
  value: valueSchema,
  isAgreed: z.boolean().nullable(),
  offer: valueSchema.nullable(),
  answer: z.string().nullable(),
  askedAt: instantSchema,
  hasNoAnswer: z.boolean(),
});

export const askedQuestionSchema = helperQuestionSchema
  .pick({ helper: true, title: true, value: true, isAgreed: true, offer: true })
  .extend({ tender: z.string(), before: valueSchema.nullable(), isOpen: z.boolean() });

export const objectionSchema = z.object({
  id: z.uuid(),
  promiseId: z.string(),
  reason: z.string(),
  quote: z.string(),
  isFixed: z.boolean(),
});

const noticeSchema = z.object({
  id: z.string(),
  url: z.url(),
  publishedAt: instantSchema,
});

export const bidSchema = z.object({
  id: z.uuid(),
  round: versionSchema,
  title: z.string(),
  buyer: z.string(),
  notice: noticeSchema.extend({ closesAt: instantSchema }),
  isExample: z.boolean(),
  isStopped: z.boolean(),
  firstDraft: firstDraftSchema.nullable(),
  readiness: z.object({
    isReady: z.boolean(),
    openPromises: z.array(z.string()).readonly(),
    unansweredRules: z.array(z.string()).readonly(),
    hasUnreadFile: z.boolean(),
    hasNewerNotice: z.boolean(),
  }) satisfies z.ZodType<BidReadiness>,
  watch: z.object({
    checkedAt: instantSchema.nullable(),
    newerNotice: noticeSchema.extend({ isRead: z.boolean() }).nullable(),
  }),
  fileNews: z
    .object({
      quotes: z.array(z.string()).readonly(),
      check: z.object({ note: z.string(), checkedAt: instantSchema }).nullable(),
    })
    .nullable(),
  buyerQuestion: z
    .object({
      text: z.string(),
      lastDay: instantSchema.nullable(),
      askedAt: instantSchema.nullable(),
    })
    .nullable(),
  unexplainedChanges: z.array(
    z.object({
      id: z.string(),
      title: z.string(),
      before: z.string().nullable(),
      after: z.string().nullable(),
    }) satisfies z.ZodType<SectionChange>,
  ),
  rules: z.array(ruleSchema),
  facts: z.array(factSchema),
  promises: z.array(promiseSchema),
  rescue: rescueSchema.nullable(),
  questions: z.array(helperQuestionSchema),
  objections: z.array(objectionSchema),
});

export const approvalRequestSchema = z.object({
  round: versionSchema,
  approvalVersion: z.int().nonnegative(),
  draftAnsweredAt: instantSchema.nullable(),
  sentence: writtenTextSchema.max(2000),
  sourceVersions: sourceVersionsSchema,
});

export const firstAnswerSchema = approvalRequestSchema.pick({
  sentence: true,
  sourceVersions: true,
});

export const approvalListSchema = z
  .array(approvalRequestSchema.extend({ promiseId: z.string() }))
  .min(1);

export const planChoiceSchema = z.object({ planId: z.string().max(1000) });

export const ownWordsSchema = z.object({ words: writtenTextSchema.max(500) });

export const helperAnswerSchema = z
  .object({
    isAgreed: z.boolean(),
    offer: valueSchema.nullable(),
    words: ownWordsSchema.shape.words.nullable(),
  })
  .refine(({ isAgreed, offer }) => !isAgreed || offer === null, 'A yes cannot have an offer');

export const answerReadingSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('yes') }),
  z.object({ kind: z.literal('no') }),
  z.object({ kind: z.literal('offer'), value: valueSchema }),
  z.object({ kind: z.literal('unclear') }),
]);

export const gapSchema = z.object({
  objectionId: z.uuid(),
  promise: z.string(),
  reason: z.string(),
});

export const proofRequestSchema = z.object({
  id: z.uuid(),
  askedAt: instantSchema,
  askAgainAt: instantSchema.nullable(),
});

export const weakBidSchema = z.object({ tender: z.string(), gaps: z.array(gapSchema).min(1) });

export const askedProofsSchema = z.object({ bids: z.array(weakBidSchema) });

export const proofListSchema = z
  .array(z.object({ objectionId: z.uuid(), words: writtenTextSchema.max(300) }))
  .min(1);

export const startChangeSchema = z.object({ startsAt: instantSchema });

export const noticeChoiceSchema = z.object({ noticeId: z.string() });

export const fileCheckSchema = z.object({
  noticeId: z.string(),
  note: writtenTextSchema.max(1000),
});

export const questionToBuyerSchema = z.object({
  noticeId: z.string(),
  text: writtenTextSchema.max(3000),
});

export const factChangeSchema = z.object({
  version: versionSchema,
  value: valueSchema,
});

export type Passage = z.infer<typeof passageSchema>;
export type Quote = z.infer<typeof quoteSchema>;
export type Fact = z.infer<typeof factSchema>;
export type Rule = z.infer<typeof ruleSchema>;
export type BidPromise = z.infer<typeof promiseSchema>;
export type Bid = z.infer<typeof bidSchema>;
export type ApprovalRequest = z.infer<typeof approvalRequestSchema>;
export type FirstAnswer = z.infer<typeof firstAnswerSchema>;
export type PromiseApprovalRequest = z.infer<typeof approvalListSchema>[number];
export type PlanMove = z.infer<typeof planMoveSchema>;
export type Rescue = z.infer<typeof rescueSchema>;
export type HelperQuestion = z.infer<typeof helperQuestionSchema>;
export type AskedQuestion = z.infer<typeof askedQuestionSchema>;
export type Objection = z.infer<typeof objectionSchema>;
export type PlanChoice = z.infer<typeof planChoiceSchema>;
export type OwnWords = z.infer<typeof ownWordsSchema>;
export type HelperAnswer = z.infer<typeof helperAnswerSchema>;
export type AnswerReading = z.infer<typeof answerReadingSchema>;
export type Gap = z.infer<typeof gapSchema>;
export type ProofRequest = z.infer<typeof proofRequestSchema>;
export type WeakBid = z.infer<typeof weakBidSchema>;
export type AskedProofs = z.infer<typeof askedProofsSchema>;
export type GivenProof = z.infer<typeof proofListSchema>[number];
export type StartChange = z.infer<typeof startChangeSchema>;
export type NoticeChoice = z.infer<typeof noticeChoiceSchema>;
export type FileCheck = z.infer<typeof fileCheckSchema>;
export type QuestionToBuyer = z.infer<typeof questionToBuyerSchema>;
export type FactChange = z.infer<typeof factChangeSchema>;
