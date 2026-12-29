import { Injectable } from '@nestjs/common';
import { maxUploadsPerVisitor, type Upload } from '@tender/contract';
import { Database } from '../db/database.js';
import type { VisitorId } from '../visitors/visitor-id.js';
import { lockVisitor } from '../visitors/visitors.queries.js';
import type { PdfFile } from './pdf-file.pipe.js';
import {
  countUploads,
  deleteUpload,
  insertUpload,
  listUploads,
  type UploadRow,
} from './uploads.queries.js';

export type SaveUploadResult =
  { kind: 'saved'; upload: Upload } | { kind: 'limitReached' } | { kind: 'visitorNotFound' };

@Injectable()
export class UploadsService {
  constructor(private readonly database: Database) {}

  async list(visitorId: VisitorId): Promise<Upload[]> {
    const rows = await this.database.asVisitor(visitorId, (tx) => listUploads(tx, visitorId));
    return rows.map(toUpload);
  }

  save(visitorId: VisitorId, file: PdfFile): Promise<SaveUploadResult> {
    return this.database.asVisitor(visitorId, async (tx) => {
      if (!(await lockVisitor(tx, visitorId))) {
        return { kind: 'visitorNotFound' };
      }
      if ((await countUploads(tx, visitorId)) >= maxUploadsPerVisitor) {
        return { kind: 'limitReached' };
      }
      return { kind: 'saved', upload: toUpload(await insertUpload(tx, visitorId, file)) };
    });
  }

  remove(visitorId: VisitorId, uploadId: string): Promise<boolean> {
    return this.database.asVisitor(visitorId, (tx) => deleteUpload(tx, visitorId, uploadId));
  }
}

function toUpload(row: UploadRow): Upload {
  return {
    ...row,
    createdAt: row.createdAt.toISOString(),
    expiresAt: row.expiresAt.toISOString(),
  };
}
