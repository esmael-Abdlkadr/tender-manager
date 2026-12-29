import { Module } from '@nestjs/common';
import { ContractsFinder } from './contracts-finder.js';
import { WinnersService } from './winners.service.js';

@Module({
  providers: [ContractsFinder, WinnersService],
  exports: [ContractsFinder, WinnersService],
})
export class WinnersModule {}
