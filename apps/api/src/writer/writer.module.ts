import { Module } from '@nestjs/common';
import { AiModule } from '../ai/ai.module.js';
import { ProofWriterService } from './proof-writer.service.js';
import { WriterService } from './writer.service.js';

@Module({
  imports: [AiModule],
  providers: [ProofWriterService, WriterService],
  exports: [ProofWriterService, WriterService],
})
export class WriterModule {}
