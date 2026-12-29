import { Module } from '@nestjs/common';
import { AiModule } from '../ai/ai.module.js';
import { EmailsModule } from '../emails/emails.module.js';
import { TendersModule } from '../tenders/tenders.module.js';
import { ScoutController } from './scout.controller.js';
import { ScoutService } from './scout.service.js';

@Module({
  imports: [AiModule, EmailsModule, TendersModule],
  controllers: [ScoutController],
  providers: [ScoutService],
  exports: [ScoutService],
})
export class ScoutModule {}
