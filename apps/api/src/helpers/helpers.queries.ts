import { and, asc, eq, isNull, sql } from 'drizzle-orm';
import type { Transaction } from '../db/database.js';
import { helperQuestion, objection } from '../db/schema.js';
import { type VisitorId, visitorIdSchema } from '../visitors/visitor-id.js';

export type HelperQuestionRow = typeof helperQuestion.$inferSelect;
export type ObjectionRow = typeof objection.$inferSelect;
export type NewQuestion = Pick<HelperQuestionRow, 'helper' | 'sourceId' | 'title' | 'value'>;
export type NewObjection = Pick<ObjectionRow, 'promiseId' | 'reason' | 'quote' | 'isFixed'>;

export function listQuestions(
  tx: Transaction,
  visitorId: VisitorId,
  bidId: string,
): Promise<HelperQuestionRow[]> {
  return tx
    .select()
    .from(helperQuestion)
    .where(and(eq(helperQuestion.visitorId, visitorId), eq(helperQuestion.bidId, bidId)))
    .orderBy(asc(helperQuestion.askedAt));
}

export async function insertQuestions(
  tx: Transaction,
  visitorId: VisitorId,
  bidId: string,
  questions: readonly NewQuestion[],
): Promise<HelperQuestionRow[]> {
  if (questions.length === 0) {
    return [];
  }
  return tx
    .insert(helperQuestion)
    .values(questions.map((row) => ({ ...row, visitorId, bidId })))
    .returning();
}

export async function findQuestionOwner(
  tx: Transaction,
  questionId: string,
): Promise<{ visitorId: VisitorId; bidId: string } | null> {
  const { rows } = await tx.execute<{ visitorId: string; bidId: string }>(
    sql`select visitor_id as "visitorId", bid_id as "bidId" from find_question_owner(${questionId})`,
  );
  const [owner] = rows;
  return owner ? { visitorId: visitorIdSchema.parse(owner.visitorId), bidId: owner.bidId } : null;
}

export async function saveAnswer(
  tx: Transaction,
  visitorId: VisitorId,
  questionId: string,
  isAgreed: boolean,
): Promise<HelperQuestionRow | null> {
  const [row] = await tx
    .update(helperQuestion)
    .set({ isAgreed, answeredAt: sql`now()` })
    .where(
      and(
        eq(helperQuestion.visitorId, visitorId),
        eq(helperQuestion.id, questionId),
        isNull(helperQuestion.isAgreed),
      ),
    )
    .returning();
  return row ?? null;
}

export function listObjections(
  tx: Transaction,
  visitorId: VisitorId,
  bidId: string,
): Promise<ObjectionRow[]> {
  return tx
    .select()
    .from(objection)
    .where(and(eq(objection.visitorId, visitorId), eq(objection.bidId, bidId)))
    .orderBy(asc(objection.createdAt), asc(objection.id));
}

export async function fixObjections(
  tx: Transaction,
  visitorId: VisitorId,
  promiseId: string,
): Promise<void> {
  await tx
    .update(objection)
    .set({ isFixed: true })
    .where(and(eq(objection.visitorId, visitorId), eq(objection.promiseId, promiseId)));
}

export async function insertObjections(
  tx: Transaction,
  visitorId: VisitorId,
  bidId: string,
  objections: readonly NewObjection[],
): Promise<void> {
  if (objections.length > 0) {
    await tx.insert(objection).values(objections.map((row) => ({ ...row, visitorId, bidId })));
  }
}
