import { z } from 'zod';
import { planMoveSchema, valueSchema } from './bids.js';

const instantSchema = z.iso.datetime({ offset: true });

const bidNameSchema = z.object({ bidId: z.uuid(), tender: z.string() });

export const orderSchema = z.object({
  words: z
    .string()
    .trim()
    .min(3)
    .max(500)
    .refine((text) => text.isWellFormed() && !text.includes('\0'), 'This has a broken character'),
});

export const orderActionSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('changeFact'),
    factId: z.string(),
    title: z.string(),
    before: valueSchema,
    after: valueSchema,
  }),
  bidNameSchema.extend({
    kind: z.literal('saveBid'),
    planId: z.string(),
    moves: z.array(planMoveSchema).min(1),
  }),
  bidNameSchema.extend({
    kind: z.literal('changePrice'),
    before: valueSchema,
    after: valueSchema,
  }),
  bidNameSchema.extend({ kind: z.literal('stopBid') }),
  z.object({ kind: z.literal('remember'), rule: z.string() }),
  z.object({ kind: z.literal('changeBudget'), before: valueSchema, after: valueSchema }),
  z.object({
    kind: z.literal('startBid'),
    tenderId: z.string(),
    tender: z.string(),
    buyer: z.string(),
    closesAt: instantSchema,
  }),
]);

export const planAnswerSchema = z.object({ isAccepted: z.boolean() });

export type Order = z.infer<typeof orderSchema>;
export type OrderAction = z.infer<typeof orderActionSchema>;
export type PlanAnswer = z.infer<typeof planAnswerSchema>;
