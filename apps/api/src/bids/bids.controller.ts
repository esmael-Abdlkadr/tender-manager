import {
  Body,
  ConflictException,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  UnprocessableEntityException,
  UseGuards,
} from '@nestjs/common';
import { type ApprovalRequest, approvalRequestSchema, type Bid } from '@tender/contract';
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

  @Post(':id/promises/:promiseId/approve')
  @HttpCode(HttpStatus.NO_CONTENT)
  async approve(
    @CurrentVisitorId() visitorId: VisitorId,
    @Param('id', ParseUUIDPipe) bidId: string,
    @Param('promiseId') promiseId: string,
    @Body({ schema: approvalRequestSchema }) request: ApprovalRequest,
  ): Promise<void> {
    const result = await this.bids.approve(visitorId, bidId, promiseId, request);
    switch (result.kind) {
      case 'approved':
        return;
      case 'notFound':
        throw new NotFoundException('This promise does not exist');
      case 'tooLate':
        throw new ConflictException('Something changed after you opened this promise');
      case 'notSafe':
        throw new UnprocessableEntityException({
          message: 'This sentence is not safe to approve',
          status: result.status,
        });
    }
  }
}
