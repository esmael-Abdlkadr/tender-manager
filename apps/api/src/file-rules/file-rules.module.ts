import { Module } from '@nestjs/common';
import { AiModule } from '../ai/ai.module.js';
import { EmailsModule } from '../emails/emails.module.js';
import { FileReaderService } from './file-reader.service.js';
import { FileRulesController } from './file-rules.controller.js';
import { FileRulesService } from './file-rules.service.js';

@Module({
  imports: [AiModule, EmailsModule],
  controllers: [FileRulesController],
  providers: [FileReaderService, FileRulesService],
})
export class FileRulesModule {}
