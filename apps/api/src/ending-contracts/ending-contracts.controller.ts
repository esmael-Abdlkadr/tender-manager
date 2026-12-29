import {
  Body,
  ConflictException,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  UseGuards,
} from '@nestjs/common';
import { type GreetingChoice, greetingChoiceSchema } from '@tender/contract';
import type { VisitorId } from '../visitors/visitor-id.js';
import { CurrentVisitorId, VisitorGuard } from '../visitors/visitor.guard.js';
import { EndingContractsService } from './ending-contracts.service.js';

@Controller('ending-contracts')
@UseGuards(VisitorGuard)
export class EndingContractsController {
  constructor(private readonly endingContracts: EndingContractsService) {}

  @Post('greetings')
  @HttpCode(HttpStatus.NO_CONTENT)
  async greet(
    @CurrentVisitorId() visitorId: VisitorId,
    @Body({ schema: greetingChoiceSchema }) choice: GreetingChoice,
  ): Promise<void> {
    if (!(await this.endingContracts.greet(visitorId, choice))) {
      throw new ConflictException('This list is old. Open the page again.');
    }
  }
}
