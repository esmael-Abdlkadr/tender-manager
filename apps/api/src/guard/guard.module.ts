import { Module } from '@nestjs/common';
import { AiModule } from '../ai/ai.module.js';
import { EmailsModule } from '../emails/emails.module.js';
import { TendersModule } from '../tenders/tenders.module.js';
import { WatchService } from './watch.service.js';

@Module({
  imports: [AiModule, EmailsModule, TendersModule],
  providers: [WatchService],
  exports: [WatchService],
})
export class GuardModule {}
