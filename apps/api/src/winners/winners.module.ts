import { Module } from '@nestjs/common';
import { ContractSearchesService } from './contract-searches.service.js';
import { ContractsFinder } from './contracts-finder.js';
import { WinnersService } from './winners.service.js';

@Module({
  providers: [ContractSearchesService, ContractsFinder, WinnersService],
  exports: [ContractSearchesService, WinnersService],
})
export class WinnersModule {}
