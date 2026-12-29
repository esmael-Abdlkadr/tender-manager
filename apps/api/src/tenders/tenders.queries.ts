import { and, asc, desc, eq, lte } from 'drizzle-orm';
import type { Transaction } from '../db/database.js';
import { notice, ruleVersion, tender } from '../db/schema.js';

export type NoticeRow = typeof notice.$inferSelect;
export type TenderRow = typeof tender.$inferSelect;
export type RuleVersionRow = typeof ruleVersion.$inferSelect;

export type TenderAtNotice = {
  tender: TenderRow;
  notice: NoticeRow;
  previousNotice: NoticeRow | null;
  ruleVersions: RuleVersionRow[];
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
