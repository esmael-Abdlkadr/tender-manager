import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import type { Bid } from '@tender/contract';
import type { VisitorId } from '../visitors/visitor-id.js';
import { CurrentVisitorId, VisitorGuard } from '../visitors/visitor.guard.js';
import { BidsService } from './bids.service.js';

@Controller('bids')
@UseGuards(VisitorGuard)
export class BidsController {
  constructor(private readonly bids: BidsService) {}

  @Get(':id')
  async find(
    @CurrentVisitorId() visitorId: VisitorId,
    @Param('id', ParseUUIDPipe) bidId: string,
  ): Promise<Bid> {
    const bid = await this.bids.find(visitorId, bidId);
    if (!bid) {
      throw new NotFoundException('This bid does not exist');
    }
    return bid;
  }

  @Post(':id/replay')
  @HttpCode(HttpStatus.NO_CONTENT)
  async replay(
    @CurrentVisitorId() visitorId: VisitorId,
    @Param('id', ParseUUIDPipe) bidId: string,
  ): Promise<void> {
    if (!(await this.bids.replay(visitorId, bidId))) {
      throw new NotFoundException('This bid does not exist');
    }
  }
}
