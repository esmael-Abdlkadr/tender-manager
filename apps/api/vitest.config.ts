import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    name: 'api',
    include: ['src/**/*.test.ts'],
    globalSetup: 'src/testing/test-database.ts',
    testTimeout: 15_000,
    hookTimeout: 20_000,
    expect: { poll: { timeout: 5_000 } },
  },
});
