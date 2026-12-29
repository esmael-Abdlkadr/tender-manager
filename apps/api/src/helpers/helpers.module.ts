import { Module } from '@nestjs/common';
import { EmailsModule } from '../emails/emails.module.js';
import { JobsModule } from '../jobs/jobs.module.js';
import { AnswersController } from './answers.controller.js';
import { HelpersController } from './helpers.controller.js';
import { HelpersService } from './helpers.service.js';

@Module({
  imports: [EmailsModule, JobsModule],
  controllers: [AnswersController, HelpersController],
  providers: [HelpersService],
})
export class HelpersModule {}
