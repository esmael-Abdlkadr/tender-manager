import { Module } from '@nestjs/common';
import { ContractsFinder } from './contracts-finder.js';
import { WinnersService } from './winners.service.js';

@Module({ providers: [ContractsFinder, WinnersService], exports: [WinnersService] })
export class WinnersModule {}
