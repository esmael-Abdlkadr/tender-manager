import { Controller, HttpCode, HttpStatus, Post, UseGuards } from '@nestjs/common';
import { TimerGuard } from './timer.guard.js';
import { type TimerReport, TimerService } from './timer.service.js';

@Controller('timer')
@UseGuards(TimerGuard)
export class TimerController {
  constructor(private readonly timer: TimerService) {}

  @Post()
  @HttpCode(HttpStatus.OK)
  run(): Promise<TimerReport> {
    return this.timer.run();
  }
}
