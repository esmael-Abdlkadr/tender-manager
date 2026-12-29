import { z } from 'zod';

export const emailStateSchema = z.enum([
  'waiting',
  'sending',
  'sent',
  'unsure',
  'failed',
  'limitReached',
  'notConnected',
]);

export const emailRecipientSchema = z.enum(['team', 'buyer']);

export const emailSchema = z.object({
  id: z.string(),
  subject: z.string(),
  body: z.string(),
  state: emailStateSchema,
});

const entrySchema = z.object({ id: z.string(), at: z.iso.datetime({ offset: true }) });

const activityEntrySchema = z.discriminatedUnion('kind', [
  entrySchema.extend({
    kind: z.literal('notice'),
    url: z.url(),
    changedRules: z.array(z.string()),
  }),
  entrySchema.extend({
    kind: z.literal('fact'),
    title: z.string(),
    before: z.string(),
    after: z.string(),
  }),
  entrySchema.extend({ kind: z.literal('sentence'), promise: z.string(), isWritten: z.boolean() }),
  entrySchema.extend({ kind: z.literal('firstDraft'), isWritten: z.boolean() }),
  entrySchema.extend({ kind: z.literal('approval'), promise: z.string(), sentence: z.string() }),
  entrySchema.extend({ kind: z.literal('file'), note: z.string() }),
  entrySchema.extend({
    kind: z.literal('rules'),
    fileName: z.string(),
    titles: z.array(z.string()),
  }),
  entrySchema.extend({
    kind: z.literal('email'),
    recipient: emailRecipientSchema,
    ...emailSchema.shape,
  }),
]);

export const activitySchema = z.array(activityEntrySchema);

export type EmailRecipient = z.infer<typeof emailRecipientSchema>;
export type EmailState = z.infer<typeof emailStateSchema>;
export type Email = z.infer<typeof emailSchema>;
export type ActivityEntry = z.infer<typeof activityEntrySchema>;
