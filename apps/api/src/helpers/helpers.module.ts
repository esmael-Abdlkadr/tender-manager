import { Module } from '@nestjs/common';
import { CalendarModule } from '../calendar/calendar.module.js';
import { EmailsModule } from '../emails/emails.module.js';
import { JobsModule } from '../jobs/jobs.module.js';
import { AnswersController } from './answers.controller.js';
import { HelpersController } from './helpers.controller.js';
import { HelpersService } from './helpers.service.js';

@Module({
  imports: [CalendarModule, EmailsModule, JobsModule],
  controllers: [AnswersController, HelpersController],
  providers: [HelpersService],
  exports: [HelpersService],
})
export class HelpersModule {}
