import { z } from 'zod';
import { ruleSchema } from './bids.js';
import { aiFailureSchema } from './jobs.js';

export const maxUploadBytes = 5 * 1024 * 1024;
export const maxUploadsPerVisitor = 2;

const foundRuleSchema = ruleSchema.omit({ version: true });

const fileReadingSchema = z.object({
  noticeId: z.string(),
  state: z.enum(['reading', 'done', 'failed']),
  failure: z.enum([...aiFailureSchema.options, 'noText', 'cannotOpen']).nullable(),
  readPages: z.int().nonnegative(),
  pageCount: z.int().nonnegative(),
  rules: z.array(foundRuleSchema).readonly(),
  isUsed: z.boolean(),
});

export const uploadSchema = z.object({
  id: z.uuid(),
  fileName: z.string(),
  byteSize: z.int().positive(),
  createdAt: z.iso.datetime(),
  expiresAt: z.iso.datetime(),
  reading: fileReadingSchema.nullable(),
});

export const uploadListSchema = z.array(uploadSchema);

export const ruleChoiceSchema = z.object({
  uploadId: z.uuid(),
  ruleIds: z.array(z.string()).min(1),
});

export type FoundRule = z.infer<typeof foundRuleSchema>;
export type FileReading = z.infer<typeof fileReadingSchema>;
export type Upload = z.infer<typeof uploadSchema>;
export type RuleChoice = z.infer<typeof ruleChoiceSchema>;
