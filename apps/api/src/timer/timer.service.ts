import { Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import { Database } from '../db/database.js';
import { type WatchReport, WatchService } from '../guard/watch.service.js';
import { type ScoutReport, ScoutService } from '../scout/scout.service.js';
import { deleteExpiredUploads } from './timer.queries.js';

export type TimerReport = WatchReport & ScoutReport & { deletedUploads: number };

@Injectable()
export class TimerService implements OnModuleDestroy {
  private readonly logger = new Logger(TimerService.name);
  private running: Promise<void> | null = null;

  constructor(
    private readonly database: Database,
    private readonly watch: WatchService,
    private readonly scout: ScoutService,
  ) {}

  async onModuleDestroy(): Promise<void> {
    await this.running;
  }

  start(): void {
    this.running ??= this.run()
      .then((report) => {
        this.logger.log(JSON.stringify(report));
      })
      .catch((error: unknown) => {
        this.logger.error('The timer stopped', error instanceof Error ? error.stack : '');
      })
      .finally(() => {
        this.running = null;
      });
  }

  async run(): Promise<TimerReport> {
    const deletedUploads = await this.database.asSystem(deleteExpiredUploads);
    const watchReport = await this.watch.checkTenders();
    return { deletedUploads, ...watchReport, ...(await this.scout.findTenders()) };
  }
}
