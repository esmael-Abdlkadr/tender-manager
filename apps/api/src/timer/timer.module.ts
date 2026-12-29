import { Module } from '@nestjs/common';
import { GuardModule } from '../guard/guard.module.js';
import { TimerController } from './timer.controller.js';
import { TimerService } from './timer.service.js';

@Module({
  imports: [GuardModule],
  controllers: [TimerController],
  providers: [TimerService],
})
export class TimerModule {}
