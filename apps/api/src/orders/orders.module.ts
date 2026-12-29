import { Module } from '@nestjs/common';
import { AiModule } from '../ai/ai.module.js';
import { WinnersModule } from '../winners/winners.module.js';
import { OrderPlannerService } from './order-planner.service.js';

@Module({
  imports: [AiModule, WinnersModule],
  providers: [OrderPlannerService],
  exports: [OrderPlannerService],
})
export class OrdersModule {}
