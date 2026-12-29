import { Module } from '@nestjs/common';
import { AiModule } from '../ai/ai.module.js';
import { EmailsModule } from '../emails/emails.module.js';
import { WinnersModule } from '../winners/winners.module.js';
import { EndingContractsController } from './ending-contracts.controller.js';
import { EndingContractsService } from './ending-contracts.service.js';

@Module({
  imports: [AiModule, EmailsModule, WinnersModule],
  controllers: [EndingContractsController],
  providers: [EndingContractsService],
  exports: [EndingContractsService],
})
export class EndingContractsModule {}
