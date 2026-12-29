import { Controller, Get, Res, StreamableFile, UseGuards } from '@nestjs/common';
import type { Response } from 'express';
import type { VisitorId } from '../visitors/visitor-id.js';
import { CurrentVisitorId, VisitorGuard } from '../visitors/visitor.guard.js';
import { writeCalendarFile } from './calendar-file.js';
import { CalendarService } from './calendar.service.js';

@Controller('dates')
@UseGuards(VisitorGuard)
export class DatesController {
  constructor(private readonly calendar: CalendarService) {}

  @Get('file')
  async readFile(
    @CurrentVisitorId() visitorId: VisitorId,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    const dates = await this.calendar.listDates(visitorId);
    response.attachment('Tender dates.ics');
    return new StreamableFile(Buffer.from(writeCalendarFile(dates, new Date())));
  }
}
