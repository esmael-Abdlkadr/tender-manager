import { Module } from '@nestjs/common';
import { GuardModule } from '../guard/guard.module.js';
import { ShiftsModule } from '../shifts/shifts.module.js';
import { ScoutModule } from '../scout/scout.module.js';
import { TimerController } from './timer.controller.js';
import { TimerService } from './timer.service.js';

@Module({
  imports: [GuardModule, ScoutModule, ShiftsModule],
  controllers: [TimerController],
  providers: [TimerService],
})
export class TimerModule {}
