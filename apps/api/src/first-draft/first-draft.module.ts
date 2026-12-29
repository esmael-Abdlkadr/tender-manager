import { Module } from '@nestjs/common';
import { AiModule } from '../ai/ai.module.js';
import { FirstDraftController } from './first-draft.controller.js';
import { FirstDraftService } from './first-draft.service.js';

@Module({
  imports: [AiModule],
  controllers: [FirstDraftController],
  providers: [FirstDraftService],
  exports: [FirstDraftService],
})
export class FirstDraftModule {}
