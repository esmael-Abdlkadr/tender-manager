import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Client } from 'pg';
import { z } from 'zod';
import { readScoutNews, type ScoutNews } from './found-tender.js';
import { saveScoutNews } from './scout.queries.js';

const tendersFile = join(import.meta.dirname, '../../../../fixtures/found-tenders.json');

export async function readFirstTenders(): Promise<ScoutNews[]> {
  const releases = z.array(z.unknown()).parse(JSON.parse(await readFile(tendersFile, 'utf8')));
  return releases.flatMap((release) => readScoutNews(release) ?? []);
}

export async function saveFirstTenders(databaseUrl: string): Promise<void> {
  const news = await readFirstTenders();
  const client = new Client({ connectionString: databaseUrl });
  await client.connect();
  try {
    const db = drizzle({ client, casing: 'snake_case' });
    await db.transaction((tx) => saveScoutNews(tx, news));
  } finally {
    await client.end();
  }
}
