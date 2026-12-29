import { Module } from '@nestjs/common';
import { CompanyService } from './company.service.js';
import { FactsController } from './facts.controller.js';

@Module({ controllers: [FactsController], providers: [CompanyService] })
export class CompanyModule {}
