import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import { type RuleChoice, ruleChoiceSchema } from '@tender/contract';
import { assertSaved } from '../bids/bids.controller.js';
import type { VisitorId } from '../visitors/visitor-id.js';
import { CurrentVisitorId, VisitorGuard } from '../visitors/visitor.guard.js';
import { FileReaderService } from './file-reader.service.js';
import { FileRulesService } from './file-rules.service.js';

@Controller('bids/:id')
@UseGuards(VisitorGuard)
export class FileRulesController {
  constructor(
    private readonly reader: FileReaderService,
    private readonly fileRules: FileRulesService,
  ) {}

  @Post('files/:uploadId/reading')
  @HttpCode(HttpStatus.ACCEPTED)
  async read(
    @CurrentVisitorId() visitorId: VisitorId,
    @Param('id', ParseUUIDPipe) bidId: string,
    @Param('uploadId', ParseUUIDPipe) uploadId: string,
  ): Promise<void> {
    if (!(await this.reader.start(visitorId, bidId, uploadId))) {
      throw new NotFoundException('This file does not exist');
    }
  }

  @Post('rules')
  @HttpCode(HttpStatus.NO_CONTENT)
  async use(
    @CurrentVisitorId() visitorId: VisitorId,
    @Param('id', ParseUUIDPipe) bidId: string,
    @Body({ schema: ruleChoiceSchema }) choice: RuleChoice,
  ): Promise<void> {
    assertSaved(await this.fileRules.use(visitorId, bidId, choice));
  }
}
