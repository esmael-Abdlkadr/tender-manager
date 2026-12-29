import { writeFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { z } from 'zod';

const answersFile = join(import.meta.dirname, '../../../../fixtures/ai-answers.json');

const recordedAnswersSchema = z.array(
  z.object({
    key: z.string(),
    task: z.string(),
    taskVersion: z.int(),
    model: z.string(),
    answeredAt: z.coerce.date(),
    answer: z.unknown(),
  }),
);

export type RecordedAnswer = z.infer<typeof recordedAnswersSchema>[number];

export async function readRecordedAnswers(): Promise<RecordedAnswer[]> {
  return recordedAnswersSchema.parse(JSON.parse(await readFile(answersFile, 'utf8')));
}

export function writeRecordedAnswers(answers: readonly RecordedAnswer[]): void {
  writeFileSync(answersFile, `${JSON.stringify(answers, null, 2)}\n`);
}
