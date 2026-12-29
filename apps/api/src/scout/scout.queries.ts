import type { Goal } from '@tender/contract';
import { demoGoal } from '@tender/demo';
import { and, asc, desc, eq, gt, inArray, isNotNull, isNull, lt, not, sql } from 'drizzle-orm';
import type { Transaction } from '../db/database.js';
import { foundTender, goal, scoutRun } from '../db/schema.js';
import type { VisitorId } from '../visitors/visitor-id.js';
import type { FoundTenderRow, ScoutNews } from './found-tender.js';
import type { StrictRule } from './read-rules.js';

export type ScoutRun = typeof scoutRun.$inferSelect;

const maximumReadTries = 2;
const isOpen = and(gt(foundTender.closesAt, sql`now()`), not(foundTender.isCancelled));

export async function saveScoutNews(tx: Transaction, news: readonly ScoutNews[]): Promise<void> {
  for (const item of news) {
    if (item.kind === 'cancelled') {
      await tx
        .update(foundTender)
        .set({ isCancelled: true })
        .where(eq(foundTender.id, item.tenderId));
      continue;
    }
    const unread = { rules: item.tender.sections.length === 0 ? [] : null, readTries: 0 };
    await tx
      .insert(foundTender)
      .values({ ...item.tender, ...unread })
      .onConflictDoUpdate({
        target: foundTender.id,
        set: { ...item.tender, ...unread },
        setWhere: lt(foundTender.publishedAt, item.tender.publishedAt),
      });
  }
}

export async function listOpenTenders(tx: Transaction): Promise<FoundTenderRow[]> {
  const newestOfEach = await tx
    .selectDistinctOn([foundTender.buyer, foundTender.title])
    .from(foundTender)
    .where(isOpen)
    .orderBy(foundTender.buyer, foundTender.title, desc(foundTender.publishedAt));
  return newestOfEach.toSorted((left, right) => left.closesAt.getTime() - right.closesAt.getTime());
}

export function listUnreadTenders(tx: Transaction, limit: number): Promise<FoundTenderRow[]> {
  return tx
    .select()
    .from(foundTender)
    .where(and(isOpen, isNull(foundTender.rules), lt(foundTender.readTries, maximumReadTries)))
    .orderBy(desc(foundTender.publishedAt))
    .limit(limit);
}

export async function saveRules(
  tx: Transaction,
  { id, noticeId }: FoundTenderRow,
  rules: readonly StrictRule[],
): Promise<void> {
  await tx
    .update(foundTender)
    .set({ rules })
    .where(and(eq(foundTender.id, id), eq(foundTender.noticeId, noticeId)));
}

export async function countReadTry(tx: Transaction, { id }: FoundTenderRow): Promise<void> {
  await tx
    .update(foundTender)
    .set({ readTries: sql`${foundTender.readTries} + 1` })
    .where(eq(foundTender.id, id));
}

export function listUnannouncedTenders(tx: Transaction): Promise<FoundTenderRow[]> {
  return tx
    .select()
    .from(foundTender)
    .where(and(isOpen, isNotNull(foundTender.rules), isNull(foundTender.announcedAt)))
    .orderBy(asc(foundTender.closesAt))
    .for('update', { skipLocked: true });
}

export async function markAnnounced(tx: Transaction, tenderIds: readonly string[]): Promise<void> {
  await tx
    .update(foundTender)
    .set({ announcedAt: sql`now()` })
    .where(inArray(foundTender.id, [...tenderIds]));
}

export async function findLastRun(tx: Transaction): Promise<ScoutRun | null> {
  const [run] = await tx.select().from(scoutRun).orderBy(desc(scoutRun.readUntil)).limit(1);
  return run ?? null;
}

export async function insertRun(
  tx: Transaction,
  run: Pick<ScoutRun, 'readUntil' | 'readNotices'>,
): Promise<void> {
  await tx.insert(scoutRun).values(run).onConflictDoNothing();
}

export async function readGoal(tx: Transaction, visitorId: VisitorId): Promise<Goal> {
  const [saved] = await tx
    .select({ about: goal.about, words: goal.words, maximumPounds: goal.maximumPounds })
    .from(goal)
    .where(eq(goal.visitorId, visitorId));
  return saved ? { ...saved, about: saved.about || demoGoal.about } : demoGoal;
}

export async function saveGoal(
  tx: Transaction,
  visitorId: VisitorId,
  newGoal: Goal,
): Promise<void> {
  await tx
    .insert(goal)
    .values({ ...newGoal, visitorId })
    .onConflictDoUpdate({ target: goal.visitorId, set: newGoal });
}
