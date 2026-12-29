import { Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import { readPdf } from '@tender/pdf';
import { AiService } from '../ai/ai.service.js';
import { readBid, type SavedBid } from '../bids/bids.queries.js';
import { Database } from '../db/database.js';
import { readChange } from '../guard/read-change.js';
import type { VisitorId } from '../visitors/visitor-id.js';
import {
  findFileContent,
  type ReadingResult,
  saveReading,
  startReading,
} from './file-rules.queries.js';
import { toFileInput, toFoundRules } from './found-rules.js';

type Work = { uploadId: string; content: Buffer; saved: SavedBid };

@Injectable()
export class FileReaderService implements OnModuleDestroy {
  private readonly logger = new Logger(FileReaderService.name);
  private readonly running = new Set<Promise<void>>();

  constructor(
    private readonly database: Database,
    private readonly ai: AiService,
  ) {}

  async onModuleDestroy(): Promise<void> {
    await Promise.all(this.running);
  }

  async start(visitorId: VisitorId, bidId: string, uploadId: string): Promise<boolean> {
    const started = await this.database.asVisitor(visitorId, async (tx) => {
      const saved = await readBid(tx, visitorId, bidId);
      const content = await findFileContent(tx, visitorId, uploadId);
      if (!saved || !content) {
        return null;
      }
      const isNew = await startReading(tx, visitorId, uploadId, saved.notice.id);
      return { work: { uploadId, content, saved }, isNew };
    });

    if (started?.isNew) {
      this.runInBackground(visitorId, started.work);
    }
    return started !== null;
  }

  private runInBackground(visitorId: VisitorId, work: Work): void {
    const reading = this.run(visitorId, work)
      .catch((error: unknown) => {
        this.logger.error('Reading a file stopped', error instanceof Error ? error.stack : '');
      })
      .finally(() => this.running.delete(reading));
    this.running.add(reading);
  }

  private async run(visitorId: VisitorId, work: Work): Promise<void> {
    const result = await this.read(visitorId, work);
    await this.database.asVisitor(visitorId, (tx) =>
      saveReading(tx, visitorId, work.uploadId, work.saved.notice.id, result),
    );
  }

  private async read(visitorId: VisitorId, { content, saved }: Work): Promise<ReadingResult> {
    const file = await readPdf(content);
    if (!file) {
      return failed('cannotOpen', { readPages: 0, pageCount: 0 });
    }
    const size = { readPages: file.pages.length, pageCount: file.pageCount };
    const pages = file.pages.filter(({ text }) => text !== '');
    if (pages.length === 0) {
      return failed('noText', size);
    }

    const { notice, ruleVersions } = saved;
    const result = await this.ai.askPrivately(
      visitorId,
      readChange,
      toFileInput(ruleVersions, pages),
    );
    return result.kind === 'answered'
      ? {
          ...size,
          state: 'done',
          failure: null,
          rules: toFoundRules(result.answer, ruleVersions, notice),
        }
      : failed(result.kind, size);
  }
}

function failed(
  failure: ReadingResult['failure'],
  size: Pick<ReadingResult, 'readPages' | 'pageCount'>,
): ReadingResult {
  return { ...size, state: 'failed', failure, rules: [] };
}
