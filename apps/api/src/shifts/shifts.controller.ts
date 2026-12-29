import { Body, Controller, Get, HttpCode, HttpStatus, Post, Put, UseGuards } from '@nestjs/common';
import { type Morning, type WorkChoice, workChoiceSchema } from '@tender/contract';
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

  @Put('work')
  @HttpCode(HttpStatus.NO_CONTENT)
  changeWork(
    @CurrentVisitorId() visitorId: VisitorId,
    @Body({ schema: workChoiceSchema }) { worksAlone }: WorkChoice,
  ): Promise<void> {
    return this.shifts.changeWork(visitorId, worksAlone);
  }
}
