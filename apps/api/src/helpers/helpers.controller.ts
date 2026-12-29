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
  type HelperAnswer,
  helperAnswerSchema,
  type PlanChoice,
  planChoiceSchema,
  type Proof,
  proofSchema,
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

  @Post('objections/:objectionId/proof')
  @HttpCode(HttpStatus.NO_CONTENT)
  async addProof(
    @CurrentVisitorId() visitorId: VisitorId,
    @Param('id', ParseUUIDPipe) bidId: string,
    @Param('objectionId', ParseUUIDPipe) objectionId: string,
    @Body({ schema: proofSchema }) { words }: Proof,
  ): Promise<void> {
    assertSaved(await this.helpers.addProof(visitorId, bidId, objectionId, words));
  }

  @Post('questions/:questionId/answer')
  @HttpCode(HttpStatus.NO_CONTENT)
  async answer(
    @CurrentVisitorId() visitorId: VisitorId,
    @Param('id', ParseUUIDPipe) bidId: string,
    @Param('questionId', ParseUUIDPipe) questionId: string,
    @Body({ schema: helperAnswerSchema }) { isAgreed }: HelperAnswer,
  ): Promise<void> {
    assertSaved(await this.helpers.answer(visitorId, bidId, questionId, isAgreed));
  }
}
