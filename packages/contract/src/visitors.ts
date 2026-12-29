import { z } from 'zod';

export const visitorSchema = z.object({
  startedAt: z.iso.datetime(),
});

export type Visitor = z.infer<typeof visitorSchema>;
