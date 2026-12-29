import { Module } from '@nestjs/common';
import { EmailsModule } from '../emails/emails.module.js';
import { TendersModule } from '../tenders/tenders.module.js';
import { BidStarterService } from './bid-starter.service.js';
import { BidsController } from './bids.controller.js';
import { BidsService } from './bids.service.js';

@Module({
  imports: [EmailsModule, TendersModule],
  controllers: [BidsController],
  providers: [BidsService, BidStarterService],
  exports: [BidsService, BidStarterService],
})
export class BidsModule {}
