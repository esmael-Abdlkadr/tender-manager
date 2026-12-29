import {
  Controller,
  Get,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  UseGuards,
} from '@nestjs/common';
import type { ActivityEntry } from '@tender/contract';
import type { VisitorId } from '../visitors/visitor-id.js';
import { CurrentVisitorId, VisitorGuard } from '../visitors/visitor.guard.js';
import { ActivityService } from './activity.service.js';

@Controller('bids/:id/activity')
@UseGuards(VisitorGuard)
export class ActivityController {
  constructor(private readonly activity: ActivityService) {}

  @Get()
  async list(
    @CurrentVisitorId() visitorId: VisitorId,
    @Param('id', ParseUUIDPipe) bidId: string,
  ): Promise<ActivityEntry[]> {
    const entries = await this.activity.list(visitorId, bidId);
    if (!entries) {
      throw new NotFoundException('This bid does not exist');
    }
    return entries;
  }
}
