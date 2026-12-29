import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { defineConfig, devices } from '@playwright/test';

const projectRoot = join(import.meta.dirname, '../..');
const envFile = join(projectRoot, '.env');
const liveUrl = process.env.BASE_URL;
const localUrl = 'http://localhost:4173';

if (!liveUrl && existsSync(envFile)) {
  process.loadEnvFile(envFile);
}

const withoutOutsideWork = {
  GEMINI_API_KEY: '',
  GMAIL_CLIENT_ID: '',
  GMAIL_CLIENT_SECRET: '',
  GMAIL_REFRESH_TOKEN: '',
  GMAIL_RECIPIENT: '',
  CALENDAR_ID: '',
  CALENDAR_REFRESH_TOKEN: '',
  AGENT_EVERY_MINUTES: '0',
};

export default defineConfig({
  testDir: '.',
  outputDir: join(projectRoot, 'test-results'),
  forbidOnly: Boolean(process.env.CI),
  fullyParallel: true,
  timeout: liveUrl ? 120_000 : 30_000,
  expect: { timeout: liveUrl ? 90_000 : 10_000 },
  use: { baseURL: liveUrl ?? localUrl, channel: 'chrome', trace: 'retain-on-failure' },
  projects: [
    { name: 'desktop', use: devices['Desktop Chrome'] },
    { name: 'phone', use: devices['Pixel 7'] },
  ],
  webServer: liveUrl
    ? []
    : [
        {
          command: 'pnpm db:migrate && pnpm --filter @tender/api start',
          cwd: projectRoot,
          env: withoutOutsideWork,
          url: 'http://localhost:3000/api/health',
        },
        {
          command: 'pnpm --filter @tender/web build && pnpm --filter @tender/web preview',
          cwd: projectRoot,
          url: localUrl,
        },
      ],
});
