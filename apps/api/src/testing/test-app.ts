import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { inject } from 'vitest';
import { AppModule } from '../app.module.js';
import { LANGUAGE_MODELS, type LanguageModel } from '../ai/language-model.js';
import { CALENDAR, type Calendar } from '../calendar/calendar.js';
import { ENVIRONMENT, type Environment } from '../config/environment.js';
import { configureApp } from '../configure-app.js';
import { MAILER, type Mailer } from '../emails/mailer.js';
import { FindTender } from '../tenders/find-tender.js';
import { type TimerReport, TimerService } from '../timer/timer.service.js';
import { ContractsFinder } from '../winners/contracts-finder.js';
import { FakeContractsFinder } from './fake-contracts-finder.js';
import { FakeFindTender } from './fake-find-tender.js';

export const timerSecret = 'timer-secret-that-is-only-for-tests';

type TestAppOptions = {
  agentEveryMinutes?: number;
  databaseUrl?: string;
  models?: readonly LanguageModel[];
  quickModels?: readonly LanguageModel[];
  findTender?: Pick<FindTender, 'readRecord' | 'readReleases'>;
  contractsFinder?: Pick<ContractsFinder, 'findAwarded'>;
  mailer?: Mailer | null;
  calendar?: Calendar | null;
};

export type TestApp = {
  app: NestExpressApplication;
  url: string;
  runTimer: () => Promise<TimerReport>;
};

export async function startTestApp({
  agentEveryMinutes = 0,
  databaseUrl = inject('databases').app,
  models = [],
  quickModels = [],
  findTender = new FakeFindTender(),
  contractsFinder = new FakeContractsFinder(),
  mailer = null,
  calendar = null,
}: TestAppOptions = {}): Promise<TestApp> {
  const environment: Environment = {
    NODE_ENV: 'test',
    PORT: 0,
    DATABASE_URL: databaseUrl,
    COOKIE_SECRET: 'cookie-secret-that-is-only-for-tests',
    TIMER_SECRET: timerSecret,
    AGENT_EVERY_MINUTES: agentEveryMinutes,
    APP_URL: 'https://tender.test',
  };
  const testingModule = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(ENVIRONMENT)
    .useValue(environment)
    .overrideProvider(LANGUAGE_MODELS)
    .useValue({ careful: models, quick: quickModels })
    .overrideProvider(FindTender)
    .useValue(findTender)
    .overrideProvider(ContractsFinder)
    .useValue(contractsFinder)
    .overrideProvider(MAILER)
    .useValue(mailer)
    .overrideProvider(CALENDAR)
    .useValue(calendar)
    .compile();

  const app = testingModule.createNestApplication<NestExpressApplication>({ logger: false });
  configureApp(app);
  await app.listen(0, '127.0.0.1');
  return { app, url: await app.getUrl(), runTimer: () => app.get(TimerService).run() };
}
