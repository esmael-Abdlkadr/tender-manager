import type { BidDate } from '@tender/contract';
import type { Calendar, CalendarChange } from '../calendar/calendar.js';

export class FakeCalendar implements Calendar {
  readonly dates = new Map<string, BidDate>();
  private isUp = true;

  goDown(): void {
    this.isUp = false;
  }

  listTitles(): string[] {
    return [...this.dates.values()].map(({ at, kind, tender }) => `${kind} ${tender} ${at}`);
  }

  change({ remove, save }: CalendarChange): Promise<boolean> {
    if (this.isUp) {
      for (const date of save) {
        this.dates.set(date.id, date);
      }
      for (const id of remove) {
        this.dates.delete(id);
      }
    }
    return Promise.resolve(this.isUp);
  }
}
