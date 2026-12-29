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
  UseGuards,
} from '@nestjs/common';
import { type AskedProofs, type GivenProof, proofListSchema } from '@tender/contract';
import { assertSaved } from '../bids/bids.controller.js';
import type { VisitorId } from '../visitors/visitor-id.js';
import { CurrentVisitorId, VisitorGuard } from '../visitors/visitor.guard.js';
import { ProofsService } from './proofs.service.js';

@Controller()
export class ProofsController {
  constructor(private readonly proofs: ProofsService) {}

  @Post('proofs')
  @UseGuards(VisitorGuard)
  @HttpCode(HttpStatus.NO_CONTENT)
  async give(
    @CurrentVisitorId() visitorId: VisitorId,
    @Body({ schema: proofListSchema }) proofs: GivenProof[],
  ): Promise<void> {
    assertSaved(await this.proofs.give(visitorId, proofs));
  }

  @Post('proof-requests')
  @UseGuards(VisitorGuard)
  @HttpCode(HttpStatus.NO_CONTENT)
  async ask(@CurrentVisitorId() visitorId: VisitorId): Promise<void> {
    assertSaved(await this.proofs.ask(visitorId));
  }

  @Get('proof-requests/:requestId')
  async findAsked(@Param('requestId', ParseUUIDPipe) requestId: string): Promise<AskedProofs> {
    const asked = await this.proofs.findAsked(requestId);
    if (!asked) {
      throw new NotFoundException('This question does not exist anymore');
    }
    return asked;
  }

  @Post('proof-requests/:requestId/proofs')
  @HttpCode(HttpStatus.NO_CONTENT)
  async giveAsked(
    @Param('requestId', ParseUUIDPipe) requestId: string,
    @Body({ schema: proofListSchema }) proofs: GivenProof[],
  ): Promise<void> {
    assertSaved(await this.proofs.giveAsked(requestId, proofs));
  }
}
