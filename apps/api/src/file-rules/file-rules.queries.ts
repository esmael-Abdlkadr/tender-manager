import type { FileReading } from '@tender/contract';
import { and, asc, eq, sql } from 'drizzle-orm';
import type { Transaction } from '../db/database.js';
import { fileReading, fileRule, upload } from '../db/schema.js';
import type { SavedRule } from '../tenders/tenders.queries.js';
import type { VisitorId } from '../visitors/visitor-id.js';

export type FileRuleRow = typeof fileRule.$inferSelect;
export type FileSource = Pick<FileRuleRow, 'uploadId' | 'fileName'> & { isAnswer?: boolean };
export type ReadingResult = Pick<
  FileReading,
  'state' | 'failure' | 'readPages' | 'pageCount' | 'rules'
>;

export const isSilentReading = sql<boolean>`(
  ${fileReading.state} = 'reading' and ${fileReading.startedAt} < now() - interval '3 minutes'
)`;

export async function findFileContent(
  tx: Transaction,
  visitorId: VisitorId,
  uploadId: string,
): Promise<Buffer | null> {
  const [row] = await tx
    .select({ content: upload.content })
    .from(upload)
    .where(and(eq(upload.visitorId, visitorId), eq(upload.id, uploadId)));
  return row?.content ?? null;
}

export async function startReading(
  tx: Transaction,
  visitorId: VisitorId,
  uploadId: string,
  noticeId: string,
): Promise<boolean> {
  const { rowCount } = await tx
    .insert(fileReading)
    .values({ uploadId, visitorId, noticeId })
    .onConflictDoUpdate({
      target: fileReading.uploadId,
      set: {
        noticeId,
        state: 'reading',
        failure: null,
        readPages: 0,
        pageCount: 0,
        rules: [],
        startedAt: sql`now()`,
      },
      setWhere: sql`${fileReading.state} = 'failed'
        or ${fileReading.noticeId} <> ${noticeId}
        or ${isSilentReading}`,
    });
  return rowCount === 1;
}

export async function saveReading(
  tx: Transaction,
  visitorId: VisitorId,
  uploadId: string,
  noticeId: string,
  result: ReadingResult,
): Promise<void> {
  await tx
    .update(fileReading)
    .set(result)
    .where(
      and(
        eq(fileReading.visitorId, visitorId),
        eq(fileReading.uploadId, uploadId),
        eq(fileReading.noticeId, noticeId),
        eq(fileReading.state, 'reading'),
      ),
    );
}

export async function findReading(tx: Transaction, visitorId: VisitorId, uploadId: string) {
  const [row] = await tx
    .select({
      fileName: upload.fileName,
      noticeId: fileReading.noticeId,
      rules: fileReading.rules,
    })
    .from(fileReading)
    .innerJoin(upload, eq(upload.id, fileReading.uploadId))
    .where(and(eq(fileReading.visitorId, visitorId), eq(fileReading.uploadId, uploadId)));
  return row ?? null;
}

export function listFileRules(
  tx: Transaction,
  visitorId: VisitorId,
  bidId: string,
): Promise<FileRuleRow[]> {
  return tx
    .select()
    .from(fileRule)
    .where(and(eq(fileRule.visitorId, visitorId), eq(fileRule.bidId, bidId)))
    .orderBy(asc(fileRule.usedAt), asc(fileRule.ruleId));
}

export async function insertFileRules(
  tx: Transaction,
  visitorId: VisitorId,
  bidId: string,
  source: FileSource,
  rules: readonly SavedRule[],
): Promise<void> {
  await tx.insert(fileRule).values(rules.map((rule) => ({ ...rule, ...source, visitorId, bidId })));
}
