import { eq, lt, sql } from 'drizzle-orm';
import type { Transaction } from '../db/database.js';
import { aiAnswer, aiUsage } from '../db/schema.js';
import type { VisitorId } from '../visitors/visitor-id.js';
import { type AiTask, answerKey, checkAnswer } from './ai-task.js';

export type Spender = VisitorId | 'guard';

export type SavedAnswer<Answer> = { answer: Answer; model: string; answeredAt: Date };

const callsPerDay = { spender: 10, app: 40 };
const dayAtGoogle = sql`(now() at time zone 'America/Los_Angeles')::date`;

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
  saved: SavedAnswer<Answer>,
): Promise<void> {
  await tx
    .insert(aiAnswer)
    .values({
      ...saved,
      key: answerKey(task, input),
      task: task.name,
      taskVersion: task.version,
    })
    .onConflictDoNothing();
}

export async function takeCall(tx: Transaction, spender: Spender): Promise<boolean> {
  return (
    (await countCall(tx, spender, callsPerDay.spender)) &&
    (await countCall(tx, 'app', callsPerDay.app))
  );
}

async function countCall(tx: Transaction, spender: string, limit: number): Promise<boolean> {
  const { rowCount } = await tx
    .insert(aiUsage)
    .values({ day: dayAtGoogle, spender, calls: 1 })
    .onConflictDoUpdate({
      target: [aiUsage.day, aiUsage.spender],
      set: { calls: sql`${aiUsage.calls} + 1` },
      setWhere: lt(aiUsage.calls, limit),
    });
  return rowCount === 1;
}
