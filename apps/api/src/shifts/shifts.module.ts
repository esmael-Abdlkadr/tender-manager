import { Module } from '@nestjs/common';
import { AiModule } from '../ai/ai.module.js';
import { BidsModule } from '../bids/bids.module.js';
import { CalendarModule } from '../calendar/calendar.module.js';
import { CompanyModule } from '../company/company.module.js';
import { EmailsModule } from '../emails/emails.module.js';
import { EndingContractsModule } from '../ending-contracts/ending-contracts.module.js';
import { FirstDraftModule } from '../first-draft/first-draft.module.js';
import { HelpersModule } from '../helpers/helpers.module.js';
import { OrdersModule } from '../orders/orders.module.js';
import { ScoutModule } from '../scout/scout.module.js';
import { WinnersModule } from '../winners/winners.module.js';
import { WriterModule } from '../writer/writer.module.js';
import { CarryOutService } from './carry-out.service.js';
import { NewBidsController } from './new-bids.controller.js';
import { NightWorkService } from './night-work.service.js';
import { ShiftsController } from './shifts.controller.js';
import { ShiftsService } from './shifts.service.js';

@Module({
  imports: [
    AiModule,
    BidsModule,
    CalendarModule,
    CompanyModule,
    EmailsModule,
    EndingContractsModule,
    FirstDraftModule,
    HelpersModule,
    OrdersModule,
    ScoutModule,
    WinnersModule,
    WriterModule,
  ],
  controllers: [NewBidsController, ShiftsController],
  providers: [CarryOutService, NightWorkService, ShiftsService],
  exports: [ShiftsService],
})
export class ShiftsModule {}
