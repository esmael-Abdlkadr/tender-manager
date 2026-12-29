import { Injectable } from '@nestjs/common';
import { Database } from '../db/database.js';
import { deleteExpiredUploads } from './timer.queries.js';

export type TimerReport = { deletedUploads: number };

@Injectable()
export class TimerService {
  constructor(private readonly database: Database) {}

  async run(): Promise<TimerReport> {
    return { deletedUploads: await this.database.asSystem(deleteExpiredUploads) };
  }
}
