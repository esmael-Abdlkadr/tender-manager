import { Module } from '@nestjs/common';
import { AiModule } from '../ai/ai.module.js';
import { BidsModule } from '../bids/bids.module.js';
import { CalendarModule } from '../calendar/calendar.module.js';
import { EmailsModule } from '../emails/emails.module.js';
import { FirstDraftModule } from '../first-draft/first-draft.module.js';
import { ScoutModule } from '../scout/scout.module.js';
import { WriterModule } from '../writer/writer.module.js';
import { NewBidsController } from './new-bids.controller.js';
import { NightWorkService } from './night-work.service.js';
import { ShiftsController } from './shifts.controller.js';
import { ShiftsService } from './shifts.service.js';

@Module({
  imports: [
    AiModule,
    BidsModule,
    CalendarModule,
    EmailsModule,
    FirstDraftModule,
    ScoutModule,
    WriterModule,
  ],
  controllers: [NewBidsController, ShiftsController],
  providers: [NightWorkService, ShiftsService],
  exports: [ShiftsService],
})
export class ShiftsModule {}
