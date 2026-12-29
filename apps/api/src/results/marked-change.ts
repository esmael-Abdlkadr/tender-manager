import { z } from 'zod';

const sectionSchema = z.object({ id: z.string(), title: z.string(), text: z.string() });

const markedItemSchema = z.object({
  sectionId: z.string(),
  title: z.string(),
  before: z.string(),
  after: z.string(),
  isImportant: z.enum(['yes', 'no', 'unsure']),
});

export const markedChangeSchema = z.object({
  tenderId: z.string(),
  title: z.string(),
  buyer: z.string(),
  noticeUrl: z.url(),
  group: z.enum(['practice', 'final']),
  before: z.array(sectionSchema),
  after: z.array(sectionSchema),
  items: z.array(markedItemSchema),
});

export const findingSchema = z.object({ title: z.string(), quotes: z.array(z.string()) });

export type MarkedItem = z.infer<typeof markedItemSchema>;
export type MarkedChange = z.infer<typeof markedChangeSchema>;
export type Finding = z.infer<typeof findingSchema>;
