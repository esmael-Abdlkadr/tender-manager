import type { BidDate } from '@tender/contract';

export type CalendarChange = { save: readonly BidDate[]; remove: readonly string[] };

export type Calendar = { change: (change: CalendarChange) => Promise<boolean> };

export const CALENDAR = Symbol('CALENDAR');
