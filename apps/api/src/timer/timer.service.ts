import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from '@nestjs/common';
import { ENVIRONMENT, type Environment } from '../config/environment.js';
import { Database } from '../db/database.js';
import { type WatchReport, WatchService } from '../guard/watch.service.js';
import { findLastRun } from '../scout/scout.queries.js';
import { type ScoutReport, ScoutService } from '../scout/scout.service.js';
import { ShiftsService } from '../shifts/shifts.service.js';
import { deleteExpiredUploads } from './timer.queries.js';

export type TimerReport = WatchReport &
  ScoutReport & { deletedUploads: number; nightShifts: number };

@Injectable()
export class TimerService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(TimerService.name);
  private readonly pauseMs: number;
  private clock: NodeJS.Timeout | undefined;
  private running: Promise<void> | null = null;

  constructor(
    private readonly database: Database,
    private readonly watch: WatchService,
    private readonly scout: ScoutService,
    private readonly shifts: ShiftsService,
    @Inject(ENVIRONMENT) { AGENT_EVERY_MINUTES }: Environment,
  ) {
    this.pauseMs = AGENT_EVERY_MINUTES * 60_000;
  }

  onApplicationBootstrap(): void {
    if (this.pauseMs > 0) {
      this.clock = setInterval(() => void this.startWhenDue(), this.pauseMs);
      void this.startWhenDue();
    }
  }

  async onModuleDestroy(): Promise<void> {
    clearInterval(this.clock);
    await this.running;
  }

  async startWhenDue(): Promise<void> {
    try {
      const lastRun = await this.database.asSystem(findLastRun);
      if (!lastRun || lastRun.finishedAt.getTime() < Date.now() - this.pauseMs / 2) {
        this.start();
      }
    } catch (error) {
      this.logger.warn(`The agent could not see its last run: ${String(error)}`);
    }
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
    const scoutReport = await this.scout.findTenders();
    const nightShifts = await this.shifts.workTonight();
    return { deletedUploads, ...watchReport, ...scoutReport, nightShifts };
  }
}
