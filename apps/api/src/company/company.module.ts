import { Module } from '@nestjs/common';
import { EmailsModule } from '../emails/emails.module.js';
import { CompanyService } from './company.service.js';
import { FactsController } from './facts.controller.js';

@Module({
  imports: [EmailsModule],
  controllers: [FactsController],
  providers: [CompanyService],
})
export class CompanyModule {}
