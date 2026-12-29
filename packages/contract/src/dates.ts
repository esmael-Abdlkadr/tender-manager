import { z } from 'zod';

export const bidDateSchema = z.object({
  id: z.string(),
  bidId: z.uuid(),
  kind: z.enum(['questions', 'offer', 'start']),
  tender: z.string(),
  at: z.iso.datetime({ offset: true }),
});

export type BidDate = z.infer<typeof bidDateSchema>;
