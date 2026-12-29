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
  Res,
  StreamableFile,
  UnprocessableEntityException,
  UseGuards,
} from '@nestjs/common';
import {
  type ApprovalRequest,
  approvalListSchema,
  approvalRequestSchema,
  type Bid,
  type FileCheck,
  fileCheckSchema,
  type FirstAnswer,
  firstAnswerSchema,
  type NoticeChoice,
  noticeChoiceSchema,
  type PromiseApprovalRequest,
  type QuestionToBuyer,
  questionToBuyerSchema,
} from '@tender/contract';
import type { Response } from 'express';
import type { VisitorId } from '../visitors/visitor-id.js';
import { CurrentVisitorId, VisitorGuard } from '../visitors/visitor.guard.js';
import { type ApproveResult, type BidChangeResult, BidsService } from './bids.service.js';

@Controller('bids')
@UseGuards(VisitorGuard)
export class BidsController {
  constructor(private readonly bids: BidsService) {}

  @Get(':id')
  async find(
    @CurrentVisitorId() visitorId: VisitorId,
    @Param('id', ParseUUIDPipe) bidId: string,
  ): Promise<Bid> {
    const bid = await this.bids.find(visitorId, bidId);
    if (!bid) {
      throw new NotFoundException('This bid does not exist');
    }
    return bid;
  }

  @Get(':id/word')
  async readWordFile(
    @CurrentVisitorId() visitorId: VisitorId,
    @Param('id', ParseUUIDPipe) bidId: string,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    const result = await this.bids.writeWordFile(visitorId, bidId);
    switch (result.kind) {
      case 'written':
        response.attachment(result.file.name);
        return new StreamableFile(result.file.content);
      case 'notFound':
        throw new NotFoundException('This bid does not exist');
      case 'notReady':
        throw new ConflictException('This bid is not ready to send');
    }
  }

  @Post(':id/replay')
  @HttpCode(HttpStatus.NO_CONTENT)
  async replay(
    @CurrentVisitorId() visitorId: VisitorId,
    @Param('id', ParseUUIDPipe) bidId: string,
  ): Promise<void> {
    if (!(await this.bids.replay(visitorId, bidId))) {
      throw new NotFoundException('This bid does not exist');
    }
  }

  @Post(':id/notice')
  @HttpCode(HttpStatus.NO_CONTENT)
  async useNotice(
    @CurrentVisitorId() visitorId: VisitorId,
    @Param('id', ParseUUIDPipe) bidId: string,
    @Body({ schema: noticeChoiceSchema }) { noticeId }: NoticeChoice,
  ): Promise<void> {
    assertSaved(await this.bids.useNotice(visitorId, bidId, noticeId));
  }

  @Post(':id/file-check')
  @HttpCode(HttpStatus.NO_CONTENT)
  async checkFile(
    @CurrentVisitorId() visitorId: VisitorId,
    @Param('id', ParseUUIDPipe) bidId: string,
    @Body({ schema: fileCheckSchema }) check: FileCheck,
  ): Promise<void> {
    assertSaved(await this.bids.checkFile(visitorId, bidId, check));
  }

  @Post(':id/question')
  @HttpCode(HttpStatus.ACCEPTED)
  async askBuyer(
    @CurrentVisitorId() visitorId: VisitorId,
    @Param('id', ParseUUIDPipe) bidId: string,
    @Body({ schema: questionToBuyerSchema }) question: QuestionToBuyer,
  ): Promise<void> {
    assertSaved(await this.bids.askBuyer(visitorId, bidId, question));
  }

  @Post(':id/promises/:promiseId/approve')
  @HttpCode(HttpStatus.NO_CONTENT)
  async approve(
    @CurrentVisitorId() visitorId: VisitorId,
    @Param('id', ParseUUIDPipe) bidId: string,
    @Param('promiseId') promiseId: string,
    @Body({ schema: approvalRequestSchema }) request: ApprovalRequest,
  ): Promise<void> {
    assertApproved(await this.bids.approve(visitorId, bidId, promiseId, request));
  }

  @Post(':id/approvals')
  @HttpCode(HttpStatus.NO_CONTENT)
  async approveAll(
    @CurrentVisitorId() visitorId: VisitorId,
    @Param('id', ParseUUIDPipe) bidId: string,
    @Body({ schema: approvalListSchema }) requests: PromiseApprovalRequest[],
  ): Promise<void> {
    assertApproved(await this.bids.approveAll(visitorId, bidId, requests));
  }

  @Post(':id/stop')
  @HttpCode(HttpStatus.NO_CONTENT)
  async stop(
    @CurrentVisitorId() visitorId: VisitorId,
    @Param('id', ParseUUIDPipe) bidId: string,
  ): Promise<void> {
    assertSaved(await this.bids.stop(visitorId, bidId));
  }

  @Post(':id/rules/:ruleId/answer')
  @HttpCode(HttpStatus.NO_CONTENT)
  async answerRule(
    @CurrentVisitorId() visitorId: VisitorId,
    @Param('id', ParseUUIDPipe) bidId: string,
    @Param('ruleId') ruleId: string,
    @Body({ schema: firstAnswerSchema }) answer: FirstAnswer,
  ): Promise<void> {
    assertApproved(await this.bids.answerRule(visitorId, bidId, ruleId, answer));
  }
}

function assertApproved(result: ApproveResult): void {
  switch (result.kind) {
    case 'approved':
      return;
    case 'notFound':
      throw new NotFoundException('This promise does not exist');
    case 'tooLate':
      throw new ConflictException('Something changed after you opened this promise');
    case 'notSafe':
      throw new UnprocessableEntityException({
        message: 'This sentence is not safe to approve',
        status: result.status,
      });
  }
}

export function assertSaved(result: BidChangeResult): void {
  switch (result) {
    case 'saved':
      return;
    case 'notFound':
      throw new NotFoundException('This does not exist');
    case 'tooLate':
      throw new ConflictException('Something changed after you opened this page');
  }
}
