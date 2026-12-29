import { Body, Controller, Get, Put, UseGuards } from '@nestjs/common';
import { type Goal, goalSchema, type Scout } from '@tender/contract';
import type { VisitorId } from '../visitors/visitor-id.js';
import { CurrentVisitorId, VisitorGuard } from '../visitors/visitor.guard.js';
import { ScoutService } from './scout.service.js';

@Controller('scout')
@UseGuards(VisitorGuard)
export class ScoutController {
  constructor(private readonly scout: ScoutService) {}

  @Get()
  read(@CurrentVisitorId() visitorId: VisitorId): Promise<Scout> {
    return this.scout.read(visitorId);
  }

  @Put('goal')
  async changeGoal(
    @CurrentVisitorId() visitorId: VisitorId,
    @Body({ schema: goalSchema }) goal: Goal,
  ): Promise<Scout> {
    await this.scout.changeGoal(visitorId, goal);
    return this.scout.read(visitorId);
  }
}
