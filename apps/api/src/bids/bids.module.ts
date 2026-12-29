import { Module } from '@nestjs/common';
import { BidsController } from './bids.controller.js';
import { BidsService } from './bids.service.js';
import { PromisesController } from './promises.controller.js';

@Module({ controllers: [BidsController, PromisesController], providers: [BidsService] })
export class BidsModule {}
