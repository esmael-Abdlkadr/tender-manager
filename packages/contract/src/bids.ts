import type {
  BidReadiness,
  Check,
  PromiseStatus,
  Reason,
  SectionChange,
  Value,
  Wording,
} from '@tender/engine';
import { z } from 'zod';

const instantSchema = z.iso.datetime({ offset: true });
const versionSchema = z.int().positive();

export const valueSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('money'), pence: z.int() }),
  z.object({ kind: z.literal('instant'), time: instantSchema }),
  z.object({ kind: z.literal('number'), amount: z.number() }),
  z.object({ kind: z.literal('text'), text: z.string().trim().min(1).max(500) }),
]) satisfies z.ZodType<Value>;

const checkSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('comparison'),
    left: z.string(),
    operator: z.enum(['above', 'atLeast', 'atMost']),
    right: z.union([z.string(), valueSchema]),
    times: z.number(),
  }),
  z.object({ kind: z.literal('deadline'), deadline: z.string() }),
]) satisfies z.ZodType<Check>;

const reasonSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('checkFailed'), check: checkSchema }),
  z.object({ kind: z.literal('cannotCompare'), check: checkSchema }),
  z.object({ kind: z.literal('sourceMissing'), sourceId: z.string() }),
  z.object({ kind: z.literal('sourceChanged'), sourceId: z.string() }),
  z.object({ kind: z.literal('numberWithoutSource'), number: z.string() }),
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

const quoteSchema = z.object({ sectionId: z.string(), text: z.string() });

export const factSchema = z.object({
  id: z.string(),
  title: z.string(),
  version: versionSchema,
  value: valueSchema,
});

export const ruleSchema = factSchema.extend({
  quotes: z.array(quoteSchema).readonly(),
  before: valueSchema.nullable(),
});

export const promiseSchema = z.object({
  id: z.string(),
  title: z.string(),
  status: promiseStatusSchema,
  approvalVersion: z.int().nonnegative(),
  wording: wordingSchema,
  draft: wordingSchema.extend({ meaning: z.string() }).nullable(),
});

export const bidSchema = z.object({
  id: z.uuid(),
  title: z.string(),
  buyer: z.string(),
  notice: z.object({
    id: z.string(),
    url: z.url(),
    publishedAt: instantSchema,
    closesAt: instantSchema,
  }),
  readiness: z.object({
    isReady: z.boolean(),
    openPromises: z.array(z.string()).readonly(),
    unansweredRules: z.array(z.string()).readonly(),
  }) satisfies z.ZodType<BidReadiness>,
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
});

export const approvalRequestSchema = z.object({
  approvalVersion: z.int().nonnegative(),
  sentence: z.string().trim().min(1).max(2000),
  sourceVersions: sourceVersionsSchema,
});

export const factChangeSchema = z.object({
  version: versionSchema,
  value: valueSchema,
});

export type Quote = z.infer<typeof quoteSchema>;
export type Fact = z.infer<typeof factSchema>;
export type Rule = z.infer<typeof ruleSchema>;
export type BidPromise = z.infer<typeof promiseSchema>;
export type Bid = z.infer<typeof bidSchema>;
export type ApprovalRequest = z.infer<typeof approvalRequestSchema>;
export type FactChange = z.infer<typeof factChangeSchema>;
