import { Controller, HttpCode, HttpStatus, Inject, Post, Req, Res } from '@nestjs/common';
import type { Visitor } from '@tender/contract';
import type { Request, Response } from 'express';
import { ENVIRONMENT, type Environment } from '../config/environment.js';
import { readVisitorCookie, writeVisitorCookie } from './visitor-cookie.js';
import { VisitorsService } from './visitors.service.js';

@Controller('visitors')
export class VisitorsController {
  constructor(
    private readonly visitors: VisitorsService,
    @Inject(ENVIRONMENT) private readonly environment: Environment,
  ) {}

  @Post()
  @HttpCode(HttpStatus.OK)
  async resumeOrStart(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<Visitor> {
    const visitor = await this.visitors.resumeOrStart(readVisitorCookie(request));
    writeVisitorCookie(response, visitor.id, {
      secure: this.environment.NODE_ENV === 'production',
    });
    return { bidId: visitor.bidId, startedAt: visitor.startedAt.toISOString() };
  }
}
