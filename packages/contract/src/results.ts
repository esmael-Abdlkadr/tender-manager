import { z } from 'zod';

const changedTextSchema = z.object({ title: z.string(), text: z.string() });

const wayResultSchema = z.object({
  hasAnswer: z.boolean(),
  found: z.array(changedTextSchema),
  missed: z.array(changedTextSchema),
  falseAlarms: z.array(changedTextSchema),
  withoutProof: z.array(changedTextSchema),
});

export const resultsSchema = z.object({
  model: z.string().nullable(),
  plannedFinal: z.int().nonnegative(),
  changes: z.array(
    z.object({
      tenderId: z.string(),
      title: z.string(),
      buyer: z.string(),
      noticeUrl: z.url(),
      group: z.enum(['practice', 'final']),
      agent: wayResultSchema,
      simple: wayResultSchema,
    }),
  ),
});

export type ChangedText = z.infer<typeof changedTextSchema>;
export type WayResult = z.infer<typeof wayResultSchema>;
export type Results = z.infer<typeof resultsSchema>;
export type ChangeResult = Results['changes'][number];
