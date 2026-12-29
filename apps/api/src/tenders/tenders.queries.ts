import { and, asc, desc, eq, gt, lte, sql } from 'drizzle-orm';
import type { Transaction } from '../db/database.js';
import { notice, ruleVersion, tender } from '../db/schema.js';
import type { Release } from './notice-reader.js';

export type NoticeRow = typeof notice.$inferSelect;
export type TenderRow = typeof tender.$inferSelect;
export type RuleVersionRow = typeof ruleVersion.$inferSelect;
export type SavedRule = Omit<RuleVersionRow, 'tenderId'>;

export type NoticeTime = Pick<NoticeRow, 'id' | 'publishedAt'>;

export type TenderAtNotice = {
  tender: TenderRow;
  notice: NoticeRow;
  previousNotice: NoticeRow | null;
  ruleVersions: SavedRule[];
};

export async function readTenderAt(tx: Transaction, noticeId: string): Promise<TenderAtNotice> {
  const [current] = await tx
    .select()
    .from(notice)
    .innerJoin(tender, eq(tender.id, notice.tenderId))
    .where(eq(notice.id, noticeId));
  if (!current) {
    throw new Error(`The notice ${noticeId} is not saved`);
  }

  const untilNow = and(
    eq(notice.tenderId, current.tender.id),
    lte(notice.publishedAt, current.notice.publishedAt),
  );
  const [, previousNotice = null] = await tx
    .select()
    .from(notice)
    .where(untilNow)
    .orderBy(desc(notice.publishedAt))
    .limit(2);
  const rules = await tx
    .select({ ruleVersion })
    .from(ruleVersion)
    .innerJoin(notice, eq(notice.id, ruleVersion.noticeId))
    .where(untilNow)
    .orderBy(asc(ruleVersion.ruleId), asc(ruleVersion.version));

  return { ...current, previousNotice, ruleVersions: rules.map((row) => row.ruleVersion) };
}

export async function listTenderIds(tx: Transaction): Promise<string[]> {
  const rows = await tx.select({ id: tender.id }).from(tender).orderBy(asc(tender.id));
  return rows.map(({ id }) => id);
}

export async function findLatestNotice(tx: Transaction, tenderId: string): Promise<NoticeTime> {
  const [latest] = await tx
    .select({ id: notice.id, publishedAt: notice.publishedAt })
    .from(notice)
    .where(eq(notice.tenderId, tenderId))
    .orderBy(desc(notice.publishedAt))
    .limit(1);
  if (!latest) {
    throw new Error(`The tender ${tenderId} has no notice`);
  }
  return latest;
}

export async function findNextNotice(
  tx: Transaction,
  { tenderId, publishedAt }: NoticeRow,
): Promise<NoticeTime | null> {
  const [next] = await tx
    .select({ id: notice.id, publishedAt: notice.publishedAt })
    .from(notice)
    .where(and(eq(notice.tenderId, tenderId), gt(notice.publishedAt, publishedAt)))
    .orderBy(asc(notice.publishedAt))
    .limit(1);
  return next ?? null;
}

export async function readLatestTender(tx: Transaction, tenderId: string): Promise<TenderAtNotice> {
  return readTenderAt(tx, (await findLatestNotice(tx, tenderId)).id);
}

export async function saveTenderCheck(
  tx: Transaction,
  tenderId: string,
  releases: readonly Release[],
): Promise<void> {
  const latest = releases.at(-1);
  await tx
    .update(tender)
    .set({
      checkedAt: sql`now()`,
      latestNoticeId: latest?.id,
      latestNoticeAt: latest?.publishedAt,
    })
    .where(eq(tender.id, tenderId));
}

export async function insertTender(
  tx: Transaction,
  { buyer, id, title }: Pick<TenderRow, 'id' | 'title' | 'buyer'>,
  firstNotice: NoticeRow,
  rules: readonly RuleVersionRow[],
): Promise<void> {
  const { rowCount } = await tx.insert(tender).values({ id, title, buyer }).onConflictDoNothing();
  if (rowCount === 1) {
    await insertNotice(tx, firstNotice, rules);
  }
}

export async function insertNotice(
  tx: Transaction,
  newNotice: NoticeRow,
  changedRules: readonly RuleVersionRow[],
): Promise<void> {
  const { rowCount } = await tx.insert(notice).values(newNotice).onConflictDoNothing();
  if (rowCount === 1 && changedRules.length > 0) {
    await tx.insert(ruleVersion).values([...changedRules]);
  }
}
