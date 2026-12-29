import type { DatabaseUrls } from './test-database.js';

declare module 'vitest' {
  export interface ProvidedContext {
    databaseUrls: DatabaseUrls;
  }
}
