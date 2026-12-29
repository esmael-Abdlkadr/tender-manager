import { and, asc, eq } from 'drizzle-orm';
import type { Transaction } from '../db/database.js';
import { upload } from '../db/schema.js';
import type { VisitorId } from '../visitors/visitor-id.js';
import type { PdfFile } from './pdf-file.pipe.js';

const uploadDetails = {
  id: upload.id,
  fileName: upload.fileName,
  byteSize: upload.byteSize,
  createdAt: upload.createdAt,
  expiresAt: upload.expiresAt,
};

export type UploadRow = Omit<typeof upload.$inferSelect, 'content' | 'visitorId'>;

export function listUploads(tx: Transaction, visitorId: VisitorId): Promise<UploadRow[]> {
  return tx
    .select(uploadDetails)
    .from(upload)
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
