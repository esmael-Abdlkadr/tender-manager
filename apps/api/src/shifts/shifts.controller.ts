import {
  Body,
  ConflictException,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';
import {
  type Morning,
  type Order,
  orderSchema,
  type PlanAnswer,
  planAnswerSchema,
  type WorkChoice,
  workChoiceSchema,
} from '@tender/contract';
import type { VisitorId } from '../visitors/visitor-id.js';
import { CurrentVisitorId, VisitorGuard } from '../visitors/visitor.guard.js';
import { ShiftsService } from './shifts.service.js';

@Controller('morning')
@UseGuards(VisitorGuard)
export class ShiftsController {
  constructor(private readonly shifts: ShiftsService) {}

  @Get()
  read(@CurrentVisitorId() visitorId: VisitorId): Promise<Morning> {
    return this.shifts.read(visitorId);
  }

  @Post('shift')
  @HttpCode(HttpStatus.ACCEPTED)
  start(@CurrentVisitorId() visitorId: VisitorId): Promise<void> {
    return this.shifts.start(visitorId);
  }

  @Post('order')
  @HttpCode(HttpStatus.ACCEPTED)
  async takeOrder(
    @CurrentVisitorId() visitorId: VisitorId,
    @Body({ schema: orderSchema }) { words }: Order,
  ): Promise<void> {
    if (!(await this.shifts.takeOrder(visitorId, words))) {
      throw new ConflictException('The agent is still working. Wait until it is finished.');
    }
  }

  @Post('plans/:id')
  @HttpCode(HttpStatus.ACCEPTED)
  async answerPlan(
    @CurrentVisitorId() visitorId: VisitorId,
    @Param('id', ParseUUIDPipe) planId: string,
    @Body({ schema: planAnswerSchema }) { isAccepted }: PlanAnswer,
  ): Promise<void> {
    if (!(await this.shifts.answerPlan(visitorId, planId, isAccepted))) {
      throw new ConflictException('This plan is closed, or the agent is still working.');
    }
  }

  @Put('work')
  @HttpCode(HttpStatus.NO_CONTENT)
  changeWork(
    @CurrentVisitorId() visitorId: VisitorId,
    @Body({ schema: workChoiceSchema }) { worksAlone }: WorkChoice,
  ): Promise<void> {
    return this.shifts.changeWork(visitorId, worksAlone);
  }
}
