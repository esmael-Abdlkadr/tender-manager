import type { ShiftState, ShiftStep } from '@tender/contract';
import { and, asc, desc, eq, sql } from 'drizzle-orm';
import type { Transaction } from '../db/database.js';
import { shift, shiftStep, visitor } from '../db/schema.js';
import { type VisitorId, visitorIdSchema } from '../visitors/visitor-id.js';

export type ShiftRow = typeof shift.$inferSelect;
export type StepRow = typeof shiftStep.$inferSelect;
export type NewStep = Pick<ShiftStep, 'agent' | 'words'> &
  Partial<Pick<ShiftStep, 'detail' | 'bidId'>>;

const isWorking = eq(shift.state, 'working');
const isSilent = sql`${shift.touchedAt} < now() - interval '3 minutes'`;

export async function openShift(tx: Transaction, visitorId: VisitorId): Promise<string | null> {
  await tx
    .update(shift)
    .set({ state: 'stopped' })
    .where(and(eq(shift.visitorId, visitorId), isWorking, isSilent));
  const [row] = await tx
    .insert(shift)
    .values({ visitorId })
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

export async function findLastShift(
  tx: Transaction,
  visitorId: VisitorId,
): Promise<(ShiftRow & { steps: StepRow[] }) | null> {
  const [last] = await tx
    .select({
      id: shift.id,
      visitorId: shift.visitorId,
      startedAt: shift.startedAt,
      touchedAt: shift.touchedAt,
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
