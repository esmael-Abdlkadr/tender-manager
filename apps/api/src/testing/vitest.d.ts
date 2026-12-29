import type { SharedDatabases } from './test-database.js';

declare module 'vitest' {
  export interface ProvidedContext {
    databases: SharedDatabases;
  }
}
