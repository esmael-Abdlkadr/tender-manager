import { Module } from '@nestjs/common';
import { FindTender } from './find-tender.js';

@Module({ providers: [FindTender], exports: [FindTender] })
export class TendersModule {}
