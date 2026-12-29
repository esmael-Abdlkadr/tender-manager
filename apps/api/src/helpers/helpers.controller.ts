import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  type PlanChoice,
  planChoiceSchema,
  type StartChange,
  startChangeSchema,
} from '@tender/contract';
import { assertSaved } from '../bids/bids.controller.js';
import type { VisitorId } from '../visitors/visitor-id.js';
import { CurrentVisitorId, VisitorGuard } from '../visitors/visitor.guard.js';
import { HelpersService } from './helpers.service.js';

@Controller('bids/:id')
@UseGuards(VisitorGuard)
export class HelpersController {
  constructor(private readonly helpers: HelpersService) {}

  @Post('rescue')
  @HttpCode(HttpStatus.NO_CONTENT)
  async usePlan(
    @CurrentVisitorId() visitorId: VisitorId,
    @Param('id', ParseUUIDPipe) bidId: string,
    @Body({ schema: planChoiceSchema }) { planId }: PlanChoice,
  ): Promise<void> {
    assertSaved(await this.helpers.usePlan(visitorId, bidId, planId));
  }

  @Post('later-start')
  @HttpCode(HttpStatus.NO_CONTENT)
  async askLaterStart(
    @CurrentVisitorId() visitorId: VisitorId,
    @Param('id', ParseUUIDPipe) bidId: string,
    @Body({ schema: startChangeSchema }) { startsAt }: StartChange,
  ): Promise<void> {
    assertSaved(await this.helpers.askLaterStart(visitorId, bidId, startsAt));
  }
}
