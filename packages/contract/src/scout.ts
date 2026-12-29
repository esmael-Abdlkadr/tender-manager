import type { Decision } from '@tender/engine';
import { z } from 'zod';
import { valueSchema } from './bids.js';

const instantSchema = z.iso.datetime({ offset: true });

export const goalSchema = z.object({
  about: z.string().trim().max(400),
  words: z.string().trim().max(80),
  maximumPounds: z.int().min(1000).max(1_000_000_000),
});

const decisionSchema = z.enum([
  'bid',
  'bidIf',
  'readFile',
  'notRead',
  'doNotBid',
]) satisfies z.ZodType<Decision>;

const judgedRuleSchema = z.object({
  title: z.string(),
  result: z.enum(['met', 'path', 'notMet', 'unknown']),
  requirement: z.string().nullable(),
  actual: z.string().nullable(),
  advice: z.string().nullable(),
  quote: z.string().nullable(),
});

const judgedTenderSchema = z.object({
  id: z.string(),
  title: z.string(),
  buyer: z.string(),
  url: z.url(),
  publishedAt: instantSchema,
  closesAt: instantSchema,
  value: valueSchema.nullable(),
  hasVat: z.boolean(),
  isOurBid: z.boolean(),
  decision: decisionSchema,
  rules: z.array(judgedRuleSchema).readonly(),
});

export const scoutSchema = z.object({
  goal: goalSchema,
  lastRun: z.object({ at: instantSchema, readNotices: z.int().nonnegative() }).nullable(),
  tenders: z.array(judgedTenderSchema),
  otherTenders: z.int().nonnegative(),
});

export type Goal = z.infer<typeof goalSchema>;
export type JudgedRule = z.infer<typeof judgedRuleSchema>;
export type JudgedTender = z.infer<typeof judgedTenderSchema>;
export type Scout = z.infer<typeof scoutSchema>;
