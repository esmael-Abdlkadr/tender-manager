import { Module } from '@nestjs/common';
import { AiModule } from '../ai/ai.module.js';
import { WriterService } from './writer.service.js';

@Module({ imports: [AiModule], providers: [WriterService], exports: [WriterService] })
export class WriterModule {}
