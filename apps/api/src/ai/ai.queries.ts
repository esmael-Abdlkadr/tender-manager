import { eq } from 'drizzle-orm';
import { type DailyLimit, takeOneOfToday } from '../db/daily-limit.js';
import type { Transaction } from '../db/database.js';
import { aiAnswer, aiUsage } from '../db/schema.js';
import type { VisitorId } from '../visitors/visitor-id.js';
import { type AiTask, answerKey, checkAnswer } from './ai-task.js';
import type { Speed } from './language-model.js';

export type Spender = VisitorId | 'guard' | 'scout';

export type SavedAnswer<Answer> = { answer: Answer; model: string; answeredAt: Date };

const callsPerDay: Record<Speed, DailyLimit> = {
  careful: { spender: 10, app: 40 },
  quick: { spender: 60, app: 300 },
};

export async function findAnswer<Input extends object, Answer>(
  tx: Transaction,
  task: AiTask<Input, Answer>,
  input: Input,
): Promise<SavedAnswer<Answer> | null> {
  const [row] = await tx
    .select()
    .from(aiAnswer)
    .where(eq(aiAnswer.key, answerKey(task, input)));
  if (!row) {
    return null;
  }
  const checked = checkAnswer(task, input, row.answer);
  return checked.kind === 'answered'
    ? { answer: checked.answer, model: row.model, answeredAt: row.answeredAt }
    : null;
}

export async function insertAnswer<Input extends object, Answer>(
  tx: Transaction,
  task: AiTask<Input, Answer>,
  input: Input,
  { answer, answeredAt, model }: SavedAnswer<Answer>,
): Promise<void> {
  await tx
    .insert(aiAnswer)
    .values({
      answer,
      answeredAt,
      model,
      key: answerKey(task, input),
      task: task.name,
      taskVersion: task.version,
    })
    .onConflictDoNothing();
}

export function takeCall(tx: Transaction, spender: Spender, speed: Speed): Promise<boolean> {
  const suffix = speed === 'quick' ? '-quick' : '';
  return takeOneOfToday(tx, aiUsage, spender, callsPerDay[speed], suffix);
}
