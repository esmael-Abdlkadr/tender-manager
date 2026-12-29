import type { OrderAction, ShiftState, ShiftStep } from '@tender/contract';
import { and, asc, desc, eq, getTableColumns, isNotNull, isNull, sql } from 'drizzle-orm';
import type { Transaction } from '../db/database.js';
import { shift, shiftStep, visitor } from '../db/schema.js';
import { type VisitorId, visitorIdSchema } from '../visitors/visitor-id.js';

export type ShiftRow = typeof shift.$inferSelect;
export type StepRow = typeof shiftStep.$inferSelect;
export type NewStep = Pick<ShiftStep, 'agent' | 'words'> &
  Partial<Pick<ShiftStep, 'detail' | 'bidId'>>;
export type OrderPlan = { answer: string; actions: readonly OrderAction[] };
export type OpenPlan = OrderPlan & { id: string; order: string };

const rememberedOrders = 4;
const isWorking = eq(shift.state, 'working');
const isSilent = sql`${shift.touchedAt} < now() - interval '3 minutes'`;

export async function openShift(
  tx: Transaction,
  visitorId: VisitorId,
  order: string | null = null,
): Promise<string | null> {
  await tx
    .update(shift)
    .set({ state: 'stopped' })
    .where(and(eq(shift.visitorId, visitorId), isWorking, isSilent));
  const [row] = await tx
    .insert(shift)
    .values({ visitorId, order })
    .onConflictDoNothing()
    .returning({ id: shift.id });
  return row?.id ?? null;
}

export async function insertStep(
  tx: Transaction,
  visitorId: VisitorId,
  shiftId: string,
  step: NewStep,
): Promise<void> {
  await tx.insert(shiftStep).values({ ...step, visitorId, shiftId });
  await tx
    .update(shift)
    .set({ touchedAt: sql`now()` })
    .where(and(eq(shift.visitorId, visitorId), eq(shift.id, shiftId)));
}

export async function insertStepsOfLastShift(
  tx: Transaction,
  visitorId: VisitorId,
  steps: readonly NewStep[],
): Promise<void> {
  const [last] = await tx
    .select({ id: shift.id })
    .from(shift)
    .where(eq(shift.visitorId, visitorId))
    .orderBy(desc(shift.startedAt))
    .limit(1);
  if (last) {
    for (const step of steps) {
      await insertStep(tx, visitorId, last.id, step);
    }
  }
}

export async function tellNews(
  tx: Transaction,
  visitorId: VisitorId,
  askedAt: Date,
  news: string,
): Promise<void> {
  const [last] = await tx
    .select()
    .from(shift)
    .where(eq(shift.visitorId, visitorId))
    .orderBy(desc(shift.startedAt))
    .limit(1);
  if (last?.order && last.answer && !last.actions && last.startedAt <= askedAt) {
    await tx
      .update(shift)
      .set({ answer: news })
      .where(and(eq(shift.visitorId, visitorId), eq(shift.id, last.id)));
  }
}

export async function closeShift(
  tx: Transaction,
  visitorId: VisitorId,
  shiftId: string,
  state: Exclude<ShiftState, 'working'>,
): Promise<void> {
  await tx
    .update(shift)
    .set({ state, touchedAt: sql`now()` })
    .where(and(eq(shift.visitorId, visitorId), eq(shift.id, shiftId)));
}

export async function savePlan(
  tx: Transaction,
  visitorId: VisitorId,
  shiftId: string,
  { actions, answer }: OrderPlan,
): Promise<void> {
  await tx
    .update(shift)
    .set({ answer, actions: actions.length > 0 ? actions : null })
    .where(and(eq(shift.visitorId, visitorId), eq(shift.id, shiftId)));
}

export async function findOpenPlan(
  tx: Transaction,
  visitorId: VisitorId,
): Promise<OpenPlan | null> {
  const [last] = await tx
    .select({
      id: shift.id,
      order: shift.order,
      answer: shift.answer,
      actions: shift.actions,
      isAccepted: shift.isAccepted,
    })
    .from(shift)
    .where(and(eq(shift.visitorId, visitorId), isNotNull(shift.order)))
    .orderBy(desc(shift.startedAt))
    .limit(1);
  const { actions, answer, id, isAccepted, order } = last ?? {};
  return id && order && answer && actions && isAccepted === null
    ? { id, order, answer, actions }
    : null;
}

export async function listEarlierOrders(
  tx: Transaction,
  visitorId: VisitorId,
): Promise<{ order: string; answer: string }[]> {
  const rows = await tx
    .select({ order: shift.order, answer: shift.answer })
    .from(shift)
    .where(and(eq(shift.visitorId, visitorId), isNotNull(shift.order), isNotNull(shift.answer)))
    .orderBy(desc(shift.startedAt))
    .limit(rememberedOrders);
  return rows
    .toReversed()
    .map(({ answer, order }) => ({ order: order ?? '', answer: answer ?? '' }));
}

export async function answerPlan(
  tx: Transaction,
  visitorId: VisitorId,
  shiftId: string,
  isAccepted: boolean,
): Promise<OrderPlan | null> {
  const [row] = await tx
    .update(shift)
    .set({
      isAccepted,
      answer: isAccepted
        ? shift.answer
        : sql`${shift.answer} || ' You said no, so I changed nothing.'`,
    })
    .where(
      and(
        eq(shift.visitorId, visitorId),
        eq(shift.id, shiftId),
        isNotNull(shift.actions),
        isNull(shift.isAccepted),
      ),
    )
    .returning({ answer: shift.answer, actions: shift.actions });
  return row?.answer && row.actions ? { answer: row.answer, actions: row.actions } : null;
}

export async function findLastShift(
  tx: Transaction,
  visitorId: VisitorId,
): Promise<(ShiftRow & { steps: StepRow[] }) | null> {
  const [last] = await tx
    .select({
      ...getTableColumns(shift),
      state: sql<ShiftState>`
        case when ${isWorking} and ${isSilent} then 'stopped' else ${shift.state} end`,
    })
    .from(shift)
    .where(eq(shift.visitorId, visitorId))
    .orderBy(desc(shift.startedAt))
    .limit(1);
  if (!last) {
    return null;
  }
  const steps = await tx
    .select()
    .from(shiftStep)
    .where(and(eq(shiftStep.visitorId, visitorId), eq(shiftStep.shiftId, last.id)))
    .orderBy(asc(shiftStep.id));
  return { ...last, steps };
}

export async function deleteShifts(tx: Transaction, visitorId: VisitorId): Promise<void> {
  await tx.delete(shift).where(eq(shift.visitorId, visitorId));
}

export async function worksAlone(tx: Transaction, visitorId: VisitorId): Promise<boolean> {
  const [row] = await tx
    .select({ worksAlone: visitor.worksAlone })
    .from(visitor)
    .where(eq(visitor.id, visitorId));
  return row?.worksAlone ?? false;
}

export async function saveWorksAlone(
  tx: Transaction,
  visitorId: VisitorId,
  isOn: boolean,
): Promise<void> {
  await tx.update(visitor).set({ worksAlone: isOn }).where(eq(visitor.id, visitorId));
}

export async function listNightVisitors(tx: Transaction): Promise<VisitorId[]> {
  const { rows } = await tx.execute<{ id: string }>(sql`select list_night_visitors() as id`);
  return rows.map(({ id }) => visitorIdSchema.parse(id));
}
