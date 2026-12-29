import {
  ConflictException,
  Controller,
  HttpCode,
  HttpStatus,
  NotFoundException,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import type { StartedBid } from '@tender/contract';
import { BidStarterService } from '../bids/bid-starter.service.js';
import { CalendarService } from '../calendar/calendar.service.js';
import { FirstDraftService } from '../first-draft/first-draft.service.js';
import { ScoutService } from '../scout/scout.service.js';
import type { VisitorId } from '../visitors/visitor-id.js';
import { CurrentVisitorId, VisitorGuard } from '../visitors/visitor.guard.js';

@Controller('scout/tenders/:tenderId/bid')
@UseGuards(VisitorGuard)
export class NewBidsController {
  constructor(
    private readonly scout: ScoutService,
    private readonly starter: BidStarterService,
    private readonly firstDraft: FirstDraftService,
    private readonly calendar: CalendarService,
  ) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async start(
    @CurrentVisitorId() visitorId: VisitorId,
    @Param('tenderId') tenderId: string,
  ): Promise<StartedBid> {
    const { tenders } = await this.scout.listWork(visitorId);
    const tender = tenders.find(({ found }) => found.id === tenderId);
    if (!tender) {
      throw new NotFoundException('This tender is not open');
    }
    const result = await this.starter.start(visitorId, tender.found);
    switch (result.kind) {
      case 'started':
        await this.firstDraft.start(visitorId, result.bidId);
        this.calendar.updateInBackground(visitorId);
        return { bidId: result.bidId };
      case 'manyParts':
        throw new ConflictException(
          `This tender has ${result.count} parts. Open the notice and choose one.`,
        );
      case 'noLimits':
        throw new ConflictException('The notice does not say the price or the first day.');
      case 'exists':
        throw new ConflictException('You already have a bid for this tender.');
    }
  }
}
