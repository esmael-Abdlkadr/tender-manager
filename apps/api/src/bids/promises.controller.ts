import {
  Body,
  ConflictException,
  Controller,
  HttpCode,
  HttpStatus,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  UnprocessableEntityException,
  UseGuards,
} from '@nestjs/common';
import { type ApprovalRequest, approvalRequestSchema } from '@tender/contract';
import type { VisitorId } from '../visitors/visitor-id.js';
import { CurrentVisitorId, VisitorGuard } from '../visitors/visitor.guard.js';
import { BidsService } from './bids.service.js';

@Controller('promises')
@UseGuards(VisitorGuard)
export class PromisesController {
  constructor(private readonly bids: BidsService) {}

  @Post(':id/approve')
  @HttpCode(HttpStatus.NO_CONTENT)
  async approve(
    @CurrentVisitorId() visitorId: VisitorId,
    @Param('id', ParseUUIDPipe) promiseId: string,
    @Body({ schema: approvalRequestSchema }) request: ApprovalRequest,
  ): Promise<void> {
    const result = await this.bids.approve(visitorId, promiseId, request);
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
