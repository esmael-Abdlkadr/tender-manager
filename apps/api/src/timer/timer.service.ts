import { Injectable } from '@nestjs/common';
import { Database } from '../db/database.js';
import { type WatchReport, WatchService } from '../guard/watch.service.js';
import { deleteExpiredUploads } from './timer.queries.js';

export type TimerReport = WatchReport & { deletedUploads: number };

@Injectable()
export class TimerService {
  constructor(
    private readonly database: Database,
    private readonly watch: WatchService,
  ) {}

  async run(): Promise<TimerReport> {
    const deletedUploads = await this.database.asSystem(deleteExpiredUploads);
    return { deletedUploads, ...(await this.watch.checkTenders()) };
  }
}
