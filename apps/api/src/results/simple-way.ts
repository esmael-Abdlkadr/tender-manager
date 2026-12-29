import type { Section } from '@tender/engine';
import { z } from 'zod';
import type { AiTask } from '../ai/ai-task.js';

type Versions = { before: readonly Section[]; after: readonly Section[] };

const answerSchema = z.object({
  changes: z.array(z.object({ title: z.string(), quote: z.string() })),
});

export const findChanges: AiTask<Versions, z.infer<typeof answerSchema>> = {
  name: 'find-changes',
  version: 1,
  answerSchema: () => answerSchema,
  findProblems: () => [],
  instructions: `The input is JSON with two versions of a public tender, "before" and "after". A company already wrote its bid for the first version. Tell the company what changed and is important for its bid.

- title: what changed, in 1 to 6 words.
- quote: the line that shows it, copied exactly from the new version. If the buyer removed something, copy the line from the old version.`,
};
