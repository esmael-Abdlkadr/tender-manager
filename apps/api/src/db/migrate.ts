import { z } from 'zod';
import { saveFirstTenders } from '../scout/first-tenders.js';
import { prepareDatabase } from './prepare-database.js';

const { DATABASE_OWNER_URL, DATABASE_URL } = z
  .object({ DATABASE_OWNER_URL: z.url(), DATABASE_URL: z.url() })
  .parse(process.env);

await prepareDatabase(DATABASE_OWNER_URL, DATABASE_URL);
await saveFirstTenders(DATABASE_URL);
