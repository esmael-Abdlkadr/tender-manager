import { join } from 'node:path';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Client } from 'pg';
import { saveDemoTender } from '../tenders/demo-tender.js';
import { appRole } from './schema.js';

const migrationsFolder = join(import.meta.dirname, '../../drizzle');

export async function prepareDatabase(ownerUrl: string, appUrl: string): Promise<void> {
  const owner = new Client({ connectionString: ownerUrl });
  await owner.connect();
  try {
    await ensureAppRole(owner, new URL(appUrl));
    const db = drizzle({ client: owner, casing: 'snake_case' });
    await migrate(db, { migrationsFolder });
    await saveDemoTender(db);
  } finally {
    await owner.end();
  }
}

async function ensureAppRole(owner: Client, appUrl: URL): Promise<void> {
  if (appUrl.username !== appRole.name) {
    throw new Error(`DATABASE_URL must use the role ${appRole.name}`);
  }
  const role = owner.escapeIdentifier(appRole.name);
  const password = owner.escapeLiteral(decodeURIComponent(appUrl.password));
  const { rowCount } = await owner.query('select from pg_roles where rolname = $1', [appRole.name]);
  const statement = rowCount === 0 ? 'create' : 'alter';
  await owner.query(`${statement} role ${role} login password ${password}`);
}
