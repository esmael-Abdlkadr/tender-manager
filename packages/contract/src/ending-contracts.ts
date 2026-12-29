import { z } from 'zod';
import { emailSchema } from './activity.js';
import { valueSchema } from './bids.js';

export const endingContractSchema = z.object({
  id: z.uuid(),
  title: z.string(),
  buyer: z.string(),
  holder: z.string(),
  price: valueSchema,
  endsAt: z.iso.datetime({ offset: true }),
  url: z.url(),
});

export const watchedContractSchema = endingContractSchema.extend({
  isPosted: z.boolean(),
  email: emailSchema.nullable(),
});

const contractIdsSchema = z.array(z.uuid()).max(20);

export const greetingChoiceSchema = z
  .object({ accepted: contractIdsSchema, refused: contractIdsSchema })
  .refine(({ accepted, refused }) => accepted.length + refused.length > 0, 'Choose a contract');

export type EndingContract = z.infer<typeof endingContractSchema>;
export type WatchedContract = z.infer<typeof watchedContractSchema>;
export type GreetingChoice = z.infer<typeof greetingChoiceSchema>;
