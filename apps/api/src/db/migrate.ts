import { z } from 'zod';
import { runMigrations } from './migrations.js';

const { DATABASE_OWNER_URL, DATABASE_URL } = z
  .object({ DATABASE_OWNER_URL: z.url(), DATABASE_URL: z.url() })
  .parse(process.env);

await runMigrations(DATABASE_OWNER_URL, DATABASE_URL);
