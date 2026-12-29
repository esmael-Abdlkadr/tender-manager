import type { FileReading } from '@tender/contract';
import { and, asc, eq, sql } from 'drizzle-orm';
import type { Transaction } from '../db/database.js';
import { fileReading, fileRule, upload } from '../db/schema.js';
import { isSilentReading } from '../file-rules/file-rules.queries.js';
import type { VisitorId } from '../visitors/visitor-id.js';
import type { PdfFile } from './pdf-file.pipe.js';

const readingDetails = {
  noticeId: fileReading.noticeId,
  state: fileReading.state,
  failure: fileReading.failure,
  readPages: fileReading.readPages,
  pageCount: fileReading.pageCount,
  rules: fileReading.rules,
  isSilent: isSilentReading,
  isUsed: sql<boolean>`exists (
    select from ${fileRule}
    where ${fileRule.uploadId} = ${fileReading.uploadId}
      and ${fileRule.noticeId} = ${fileReading.noticeId}
  )`,
};

const uploadDetails = {
  id: upload.id,
  fileName: upload.fileName,
  byteSize: upload.byteSize,
  createdAt: upload.createdAt,
  expiresAt: upload.expiresAt,
};

export type UploadRow = Omit<typeof upload.$inferSelect, 'content' | 'visitorId'>;
export type ReadUploadRow = UploadRow & { reading: (FileReading & { isSilent: boolean }) | null };

export function listUploads(tx: Transaction, visitorId: VisitorId): Promise<ReadUploadRow[]> {
  return tx
    .select({ ...uploadDetails, reading: readingDetails })
    .from(upload)
    .leftJoin(fileReading, eq(fileReading.uploadId, upload.id))
    .where(eq(upload.visitorId, visitorId))
    .orderBy(asc(upload.createdAt));
}

export function countUploads(tx: Transaction, visitorId: VisitorId): Promise<number> {
  return tx.$count(upload, eq(upload.visitorId, visitorId));
}

export async function insertUpload(
  tx: Transaction,
  visitorId: VisitorId,
  file: PdfFile,
): Promise<UploadRow> {
  const [row] = await tx
    .insert(upload)
    .values({ visitorId, ...file })
    .returning(uploadDetails);
  if (!row) {
    throw new Error('The new upload was not returned');
  }
  return row;
}

export async function deleteUpload(
  tx: Transaction,
  visitorId: VisitorId,
  uploadId: string,
): Promise<boolean> {
  const { rowCount } = await tx
    .delete(upload)
    .where(and(eq(upload.visitorId, visitorId), eq(upload.id, uploadId)));
  return rowCount === 1;
}
