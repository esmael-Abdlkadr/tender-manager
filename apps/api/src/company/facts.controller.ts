import {
  Body,
  ConflictException,
  Controller,
  NotFoundException,
  Param,
  Put,
  UnprocessableEntityException,
  UseGuards,
} from '@nestjs/common';
import { type Fact, type FactChange, factChangeSchema } from '@tender/contract';
import type { VisitorId } from '../visitors/visitor-id.js';
import { CurrentVisitorId, VisitorGuard } from '../visitors/visitor.guard.js';
import { CompanyService } from './company.service.js';

@Controller('facts')
@UseGuards(VisitorGuard)
export class FactsController {
  constructor(private readonly company: CompanyService) {}

  @Put(':id')
  async change(
    @CurrentVisitorId() visitorId: VisitorId,
    @Param('id') factId: string,
    @Body({ schema: factChangeSchema }) change: FactChange,
  ): Promise<Fact> {
    const result = await this.company.changeFact(visitorId, factId, change);
    switch (result.kind) {
      case 'saved':
        return result.fact;
      case 'notFound':
        throw new NotFoundException('This fact does not exist');
      case 'tooLate':
        throw new ConflictException('This fact changed after you opened it');
      case 'wrongKind':
        throw new UnprocessableEntityException('Send the same kind of value as before');
      case 'impossible':
        throw new UnprocessableEntityException('This value is not possible for this fact');
    }
  }
}
