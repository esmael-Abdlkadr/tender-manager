import {
  ConflictException,
  Controller,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import type { VisitorId } from '../visitors/visitor-id.js';
import { CurrentVisitorId, VisitorGuard } from '../visitors/visitor.guard.js';
import { EmailsService } from './emails.service.js';

@Controller('emails')
@UseGuards(VisitorGuard)
export class EmailsController {
  constructor(private readonly emails: EmailsService) {}

  @Post(':id/send')
  @HttpCode(HttpStatus.ACCEPTED)
  async sendAgain(
    @CurrentVisitorId() visitorId: VisitorId,
    @Param('id', ParseUUIDPipe) emailId: string,
  ): Promise<void> {
    if (!(await this.emails.sendAgain(visitorId, emailId))) {
      throw new ConflictException('This email is already sent, or it does not exist');
    }
  }
}
