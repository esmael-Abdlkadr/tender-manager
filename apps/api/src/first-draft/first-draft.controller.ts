import {
  Controller,
  HttpCode,
  HttpStatus,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import type { VisitorId } from '../visitors/visitor-id.js';
import { CurrentVisitorId, VisitorGuard } from '../visitors/visitor.guard.js';
import { FirstDraftService } from './first-draft.service.js';

@Controller('bids/:id/first-draft')
@UseGuards(VisitorGuard)
export class FirstDraftController {
  constructor(private readonly firstDraft: FirstDraftService) {}

  @Post()
  @HttpCode(HttpStatus.ACCEPTED)
  async start(
    @CurrentVisitorId() visitorId: VisitorId,
    @Param('id', ParseUUIDPipe) bidId: string,
  ): Promise<void> {
    if (!(await this.firstDraft.start(visitorId, bidId))) {
      throw new NotFoundException('This bid does not exist');
    }
  }
}
