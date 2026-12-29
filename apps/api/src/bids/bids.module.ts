import { Module } from '@nestjs/common';
import { EmailsModule } from '../emails/emails.module.js';
import { BidsController } from './bids.controller.js';
import { BidsService } from './bids.service.js';

@Module({ imports: [EmailsModule], controllers: [BidsController], providers: [BidsService] })
export class BidsModule {}
