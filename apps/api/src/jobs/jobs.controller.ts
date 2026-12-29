import {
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
import type { Job } from '@tender/contract';
import type { VisitorId } from '../visitors/visitor-id.js';
import { CurrentVisitorId, VisitorGuard } from '../visitors/visitor.guard.js';
import { JobsService } from './jobs.service.js';

@Controller()
@UseGuards(VisitorGuard)
export class JobsController {
  constructor(private readonly jobs: JobsService) {}

  @Post('bids/:id/promises/:promiseId/draft')
  @HttpCode(HttpStatus.ACCEPTED)
  async start(
    @CurrentVisitorId() visitorId: VisitorId,
    @Param('id', ParseUUIDPipe) bidId: string,
    @Param('promiseId') promiseId: string,
  ): Promise<Job> {
    const job = await this.jobs.start(visitorId, bidId, promiseId);
    if (!job) {
      throw new NotFoundException('This promise does not exist');
    }
    return job;
  }

  @Get('jobs/:id')
  async find(
    @CurrentVisitorId() visitorId: VisitorId,
    @Param('id', ParseUUIDPipe) jobId: string,
  ): Promise<Job> {
    const job = await this.jobs.find(visitorId, jobId);
    if (!job) {
      throw new NotFoundException('This job does not exist');
    }
    return job;
  }
}
