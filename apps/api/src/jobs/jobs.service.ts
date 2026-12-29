import { Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import type { Job } from '@tender/contract';
import { findPromiseId } from '../bids/bids.queries.js';
import { Database } from '../db/database.js';
import type { VisitorId } from '../visitors/visitor-id.js';
import { lockVisitor } from '../visitors/visitors.queries.js';
import { WriterService } from '../writer/writer.service.js';
import {
  findJob,
  findOpenJob,
  insertJob,
  type SavedJob,
  takeSilentJob,
  updateJob,
} from './jobs.queries.js';

const maxTries = 3;

@Injectable()
export class JobsService implements OnModuleDestroy {
  private readonly logger = new Logger(JobsService.name);
  private readonly running = new Set<Promise<void>>();

  constructor(
    private readonly database: Database,
    private readonly writer: WriterService,
  ) {}

  async onModuleDestroy(): Promise<void> {
    await Promise.all(this.running);
  }

  async start(visitorId: VisitorId, bidId: string, promiseKey: string): Promise<Job | null> {
    const started = await this.database.asVisitor(visitorId, async (tx) => {
      await lockVisitor(tx, visitorId);
      const promiseId = await findPromiseId(tx, visitorId, bidId, promiseKey);
      if (!promiseId) {
        return null;
      }
      const newJobId = await insertJob(tx, visitorId, promiseId);
      const job = await findOpenJob(tx, visitorId, promiseId);
      return job && { job, isNew: job.id === newJobId };
    });

    if (started?.isNew) {
      this.runInBackground(visitorId, started.job);
    }
    return started && toJob(started.job);
  }

  async find(visitorId: VisitorId, jobId: string): Promise<Job | null> {
    const { job, isTaken } = await this.database.asVisitor(visitorId, async (tx) => ({
      isTaken: await takeSilentJob(tx, visitorId, jobId),
      job: await findJob(tx, visitorId, jobId),
    }));

    if (job && isTaken) {
      this.runInBackground(visitorId, job);
    }
    return job && toJob(job);
  }

  private runInBackground(visitorId: VisitorId, job: SavedJob): void {
    const work = this.run(visitorId, job)
      .catch((error: unknown) => {
        this.logger.error(`The job ${job.id} stopped`, error instanceof Error ? error.stack : '');
      })
      .finally(() => this.running.delete(work));
    this.running.add(work);
  }

  private async run(visitorId: VisitorId, job: SavedJob): Promise<void> {
    const save = (change: Pick<Job, 'state' | 'failure'>) =>
      this.database.asVisitor(visitorId, async (tx) => {
        await lockVisitor(tx, visitorId);
        await updateJob(tx, visitorId, job.id, change);
      });

    if (job.tries > maxTries) {
      await save({ state: 'failed', failure: 'noAnswer' });
      return;
    }
    const result = await this.writer.write(visitorId, job, (state) =>
      save({ state, failure: null }),
    );
    await save(
      result.kind === 'saved'
        ? { state: 'done', failure: null }
        : { state: 'failed', failure: result.kind },
    );
  }
}

function toJob({ id, state, failure }: SavedJob): Job {
  return { id, state, failure };
}
