import { Module } from '@nestjs/common';
import { AiModule } from '../ai/ai.module.js';
import { EndingContractsModule } from '../ending-contracts/ending-contracts.module.js';
import { WinnersModule } from '../winners/winners.module.js';
import { FindWorkService } from './find-work.service.js';
import { OrderPlannerService } from './order-planner.service.js';

@Module({
  imports: [AiModule, EndingContractsModule, WinnersModule],
  providers: [FindWorkService, OrderPlannerService],
  exports: [OrderPlannerService],
})
export class OrdersModule {}
