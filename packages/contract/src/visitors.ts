import { z } from 'zod';

export const visitorSchema = z.object({
  bidId: z.uuid(),
  startedAt: z.iso.datetime(),
});

export type Visitor = z.infer<typeof visitorSchema>;
