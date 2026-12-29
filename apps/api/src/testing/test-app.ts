import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { inject } from 'vitest';
import { AppModule } from '../app.module.js';
import { ENVIRONMENT, type Environment } from '../config/environment.js';
import { configureApp } from '../configure-app.js';

export const timerSecret = 'timer-secret-that-is-only-for-tests';

export type TestApp = { app: NestExpressApplication; url: string };

export async function startTestApp(databaseUrl = inject('databaseUrls').app): Promise<TestApp> {
  const environment: Environment = {
    NODE_ENV: 'test',
    PORT: 0,
    DATABASE_URL: databaseUrl,
    COOKIE_SECRET: 'cookie-secret-that-is-only-for-tests',
    TIMER_SECRET: timerSecret,
  };
  const testingModule = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(ENVIRONMENT)
    .useValue(environment)
    .compile();

  const app = testingModule.createNestApplication<NestExpressApplication>({ logger: false });
  configureApp(app);
  await app.listen(0, '127.0.0.1');
  return { app, url: await app.getUrl() };
}
