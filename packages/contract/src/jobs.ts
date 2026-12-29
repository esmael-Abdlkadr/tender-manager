import { z } from 'zod';

export const jobSchema = z.object({
  id: z.uuid(),
  state: z.enum(['waiting', 'writing', 'checking', 'done', 'failed']),
  failure: z.enum(['busy', 'limitReached', 'noAnswer', 'notConnected', 'tooLate']).nullable(),
});

export type Job = z.infer<typeof jobSchema>;
export type JobFailure = NonNullable<Job['failure']>;
