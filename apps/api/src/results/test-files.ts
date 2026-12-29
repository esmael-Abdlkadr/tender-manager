import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { z } from 'zod';
import { findingSchema, type MarkedChange, markedChangeSchema } from './marked-change.js';

const folder = join(import.meta.dirname, '../../../../fixtures/results');
const answersFile = join(folder, 'answers.json');

const testAnswerSchema = z.object({
  tenderId: z.string(),
  way: z.enum(['agent', 'simple']),
  model: z.string(),
  answeredAt: z.iso.datetime(),
  findings: z.array(findingSchema).nullable(),
});

export type TestAnswer = z.infer<typeof testAnswerSchema>;

export async function readMarkedChanges(): Promise<MarkedChange[]> {
  return markedChangeSchema.array().parse(await readJson(join(folder, 'changes.json')));
}

export async function readTestAnswers(): Promise<TestAnswer[]> {
  return testAnswerSchema.array().parse(await readJson(answersFile));
}

export async function writeTestAnswers(answers: readonly TestAnswer[]): Promise<void> {
  await writeFile(answersFile, `${JSON.stringify(answers, null, 2)}\n`);
}

async function readJson(file: string): Promise<unknown> {
  return JSON.parse(await readFile(file, 'utf8'));
}
