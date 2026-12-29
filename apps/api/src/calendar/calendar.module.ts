import { Module } from '@nestjs/common';
import { ENVIRONMENT, type Environment } from '../config/environment.js';
import { CALENDAR, type Calendar } from './calendar.js';
import { CalendarService } from './calendar.service.js';
import { DatesController } from './dates.controller.js';
import { GoogleCalendar } from './google-calendar.js';

function createCalendar(environment: Environment): Calendar | null {
  const {
    APP_URL: appUrl,
    CALENDAR_ID: calendarId,
    CALENDAR_REFRESH_TOKEN: refreshToken,
    GMAIL_CLIENT_ID: clientId,
    GMAIL_CLIENT_SECRET: clientSecret,
  } = environment;
  return calendarId && refreshToken && clientId && clientSecret
    ? new GoogleCalendar({ appUrl, calendarId, clientId, clientSecret, refreshToken })
    : null;
}

@Module({
  controllers: [DatesController],
  providers: [
    CalendarService,
    { provide: CALENDAR, inject: [ENVIRONMENT], useFactory: createCalendar },
  ],
  exports: [CalendarService],
})
export class CalendarModule {}
