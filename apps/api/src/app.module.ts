import { Module } from '@nestjs/common';
import { ActivityModule } from './activity/activity.module.js';
import { BidsModule } from './bids/bids.module.js';
import { CompanyModule } from './company/company.module.js';
import { ConfigModule } from './config/config.module.js';
import { DatabaseModule } from './db/database.module.js';
import { FileRulesModule } from './file-rules/file-rules.module.js';
import { FirstDraftModule } from './first-draft/first-draft.module.js';
import { HealthController } from './health/health.controller.js';
import { JobsModule } from './jobs/jobs.module.js';
import { HelpersModule } from './helpers/helpers.module.js';
import { ScoutModule } from './scout/scout.module.js';
import { ShiftsModule } from './shifts/shifts.module.js';
import { TimerModule } from './timer/timer.module.js';
import { UploadsModule } from './uploads/uploads.module.js';
import { VisitorsModule } from './visitors/visitors.module.js';

@Module({
  imports: [
    ActivityModule,
    BidsModule,
    CompanyModule,
    ConfigModule,
    DatabaseModule,
    FileRulesModule,
    FirstDraftModule,
    HelpersModule,
    JobsModule,
    ScoutModule,
    ShiftsModule,
    TimerModule,
    UploadsModule,
    VisitorsModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
