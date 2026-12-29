import { Module } from '@nestjs/common';
import { AiModule } from '../ai/ai.module.js';
import { FindTender } from '../tenders/find-tender.js';
import { WatchService } from './watch.service.js';

@Module({
  imports: [AiModule],
  providers: [FindTender, WatchService],
  exports: [WatchService],
})
export class GuardModule {}
