import { Inject, Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import type { BidDate } from '@tender/contract';
import { listBidTenders, readOpenBids } from '../bids/bids.queries.js';
import { Database } from '../db/database.js';
import type { VisitorId } from '../visitors/visitor-id.js';
import { listDateIds, listDates } from './bid-dates.js';
import { CALENDAR, type Calendar } from './calendar.js';

@Injectable()
export class CalendarService implements OnModuleDestroy {
  private readonly logger = new Logger(CalendarService.name);
  private lastUpdate: Promise<unknown> = Promise.resolve();

  constructor(
    private readonly database: Database,
    @Inject(CALENDAR) private readonly calendar: Calendar | null,
  ) {}

  get isConnected(): boolean {
    return this.calendar !== null;
  }

  async onModuleDestroy(): Promise<void> {
    await this.lastUpdate;
  }

  async listDates(visitorId: VisitorId): Promise<BidDate[]> {
    const bids = await this.database.asVisitor(visitorId, (tx) => readOpenBids(tx, visitorId));
    return bids
      .flatMap(listDates)
      .filter(({ at }) => Date.parse(at) > Date.now())
      .toSorted((left, right) => Date.parse(left.at) - Date.parse(right.at));
  }

  update(visitorId: VisitorId, deletedBidIds: readonly string[] = []): Promise<BidDate[]> {
    const update = this.lastUpdate.then(() => this.save(visitorId, deletedBidIds));
    this.lastUpdate = update.catch(() => undefined);
    return update;
  }

  updateInBackground(visitorId: VisitorId, deletedBidIds?: readonly string[]): void {
    this.update(visitorId, deletedBidIds).catch((error: unknown) => {
      this.logger.error('The dates were not saved', error instanceof Error ? error.stack : '');
    });
  }

  private async save(visitorId: VisitorId, deletedBidIds: readonly string[]): Promise<BidDate[]> {
    if (!this.calendar) {
      return [];
    }
    const dates = await this.listDates(visitorId);
    const bids = await this.database.asVisitor(visitorId, (tx) => listBidTenders(tx, visitorId));
    const openIds = new Set(dates.map(({ bidId }) => bidId));
    const closedIds = bids.map(({ bidId }) => bidId).filter((bidId) => !openIds.has(bidId));
    const change = {
      save: dates,
      remove: [...closedIds, ...deletedBidIds].flatMap(listDateIds),
    };
    return (await this.calendar.change(change)) ? dates : [];
  }
}
