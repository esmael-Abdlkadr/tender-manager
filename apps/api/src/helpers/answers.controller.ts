import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import { type AskedQuestion, type HelperAnswer, helperAnswerSchema } from '@tender/contract';
import { assertSaved } from '../bids/bids.controller.js';
import { HelpersService } from './helpers.service.js';

@Controller('answers/:questionId')
export class AnswersController {
  constructor(private readonly helpers: HelpersService) {}

  @Get()
  async read(@Param('questionId', ParseUUIDPipe) questionId: string): Promise<AskedQuestion> {
    const question = await this.helpers.findAsked(questionId);
    if (!question) {
      throw new NotFoundException('This question does not exist anymore');
    }
    return question;
  }

  @Post()
  @HttpCode(HttpStatus.NO_CONTENT)
  async answer(
    @Param('questionId', ParseUUIDPipe) questionId: string,
    @Body({ schema: helperAnswerSchema }) { isAgreed }: HelperAnswer,
  ): Promise<void> {
    assertSaved(await this.helpers.answerAsked(questionId, isAgreed));
  }
}
