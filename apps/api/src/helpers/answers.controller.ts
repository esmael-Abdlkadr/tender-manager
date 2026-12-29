import {
  Body,
  ConflictException,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  ServiceUnavailableException,
  UnprocessableEntityException,
} from '@nestjs/common';
import {
  type AnswerReading,
  type AskedQuestion,
  type HelperAnswer,
  helperAnswerSchema,
  type OwnWords,
  ownWordsSchema,
} from '@tender/contract';
import { assertSaved } from '../bids/bids.controller.js';
import { type AnswerResult, AnswersService } from './answers.service.js';

@Controller('answers/:questionId')
export class AnswersController {
  constructor(private readonly answers: AnswersService) {}

  @Get()
  async find(@Param('questionId', ParseUUIDPipe) questionId: string): Promise<AskedQuestion> {
    const question = await this.answers.findAsked(questionId);
    if (!question) {
      throw new NotFoundException('This question does not exist anymore');
    }
    return question;
  }

  @Post('reading')
  @HttpCode(HttpStatus.OK)
  async read(
    @Param('questionId', ParseUUIDPipe) questionId: string,
    @Body({ schema: ownWordsSchema }) { words }: OwnWords,
  ): Promise<AnswerReading> {
    const result = await this.answers.read(questionId, words);
    switch (result.kind) {
      case 'read':
        return result.reading;
      case 'notFound':
        throw new NotFoundException('This question does not exist anymore');
      case 'tooLate':
        throw new ConflictException('This question has an answer already');
      case 'busy':
      case 'limitReached':
      case 'noAnswer':
      case 'notConnected':
        throw new ServiceUnavailableException(
          'I cannot read your words now. Please click yes or no.',
        );
    }
  }

  @Post()
  @HttpCode(HttpStatus.NO_CONTENT)
  async answer(
    @Param('questionId', ParseUUIDPipe) questionId: string,
    @Body({ schema: helperAnswerSchema }) answer: HelperAnswer,
  ): Promise<void> {
    assertAnswered(await this.answers.answerAsked(questionId, answer));
  }
}

function assertAnswered(result: AnswerResult): void {
  if (result === 'impossible') {
    throw new UnprocessableEntityException('This value is not possible for this question');
  }
  assertSaved(result);
}
