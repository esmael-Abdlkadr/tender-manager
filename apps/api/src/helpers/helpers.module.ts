import { Module } from '@nestjs/common';
import { AiModule } from '../ai/ai.module.js';
import { CalendarModule } from '../calendar/calendar.module.js';
import { EmailsModule } from '../emails/emails.module.js';
import { JobsModule } from '../jobs/jobs.module.js';
import { WriterModule } from '../writer/writer.module.js';
import { AnswersController } from './answers.controller.js';
import { AnswersService } from './answers.service.js';
import { HelpersController } from './helpers.controller.js';
import { HelpersService } from './helpers.service.js';
import { ProofsController } from './proofs.controller.js';
import { ProofsService } from './proofs.service.js';

@Module({
  imports: [AiModule, CalendarModule, EmailsModule, JobsModule, WriterModule],
  controllers: [AnswersController, HelpersController, ProofsController],
  providers: [AnswersService, HelpersService, ProofsService],
  exports: [AnswersService, HelpersService, ProofsService],
})
export class HelpersModule {}
