import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: { projects: ['packages/engine', 'packages/pdf', 'packages/text', 'apps/api', 'apps/web'] },
});
