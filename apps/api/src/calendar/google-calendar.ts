import { Logger } from '@nestjs/common';
import type { BidDate } from '@tender/contract';
import { formatBidDate } from '@tender/text';
import {
  GoogleLogin,
  type GoogleLoginSettings,
  googleTimeLimitMs,
  nameOf,
} from '../google/google-login.js';
import { isWholeDay, toLondonDay } from './bid-dates.js';
import type { Calendar, CalendarChange } from './calendar.js';

export type GoogleCalendarSettings = GoogleLoginSettings & { calendarId: string; appUrl: string };

const calendarsUrl = 'https://www.googleapis.com/calendar/v3/calendars';
const halfHourMs = 30 * 60_000;
const dayMs = 24 * 3_600_000;
const reminderMinutes = [24 * 60, 3 * 24 * 60];
const gone = [404, 410];

export class GoogleCalendar implements Calendar {
  private readonly logger = new Logger(GoogleCalendar.name);
  private readonly login: GoogleLogin;
  private readonly eventsUrl: string;

  constructor(private readonly settings: GoogleCalendarSettings) {
    this.login = new GoogleLogin(settings);
    this.eventsUrl = `${calendarsUrl}/${encodeURIComponent(settings.calendarId)}/events`;
  }

  async change({ remove, save }: CalendarChange): Promise<boolean> {
    const token = await this.login.readToken();
    if (!token) {
      return false;
    }
    try {
      for (const date of save) {
        await this.save(token, date);
      }
      for (const id of remove) {
        await this.call(token, 'DELETE', `/${id}`, gone);
      }
      return true;
    } catch (error) {
      this.logger.warn(`Google Calendar did not take the dates: ${nameOf(error)}`);
      return false;
    }
  }

  private async save(token: string, date: BidDate): Promise<void> {
    const event = toEvent(date, this.settings.appUrl);
    const status = await this.call(token, 'PUT', `/${date.id}`, gone, event);
    if (gone.includes(status)) {
      await this.call(token, 'POST', '', [], event);
    }
  }

  private async call(
    token: string,
    method: 'DELETE' | 'POST' | 'PUT',
    path: string,
    accepted: readonly number[],
    body?: object,
  ): Promise<number> {
    const response = await fetch(`${this.eventsUrl}${path}`, {
      method,
      signal: AbortSignal.timeout(googleTimeLimitMs),
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      ...(body && { body: JSON.stringify(body) }),
    });
    if (!response.ok && !accepted.includes(response.status)) {
      this.logger.warn(`Google Calendar answered with status ${response.status}`);
      throw new Error('Google Calendar refused a date');
    }
    return response.status;
  }
}

export function toEvent(date: BidDate, appUrl: string): object {
  return {
    id: date.id,
    status: 'confirmed',
    summary: formatBidDate(date),
    source: { title: 'Tender Manager', url: new URL('/today', appUrl).href },
    reminders: {
      useDefault: false,
      overrides: reminderMinutes.map((minutes) => ({ method: 'popup', minutes })),
    },
    ...(isWholeDay(date)
      ? {
          start: { date: toLondonDay(date.at) },
          end: { date: toLondonDay(addTime(date.at, dayMs)) },
        }
      : { start: { dateTime: addTime(date.at, -halfHourMs) }, end: { dateTime: date.at } }),
  };
}

function addTime(instant: string, ms: number): string {
  return new Date(Date.parse(instant) + ms).toISOString();
}
