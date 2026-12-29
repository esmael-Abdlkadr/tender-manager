import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { demoRules, demoTender } from '@tender/demo';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { notice, ruleVersion, tender } from '../db/schema.js';
import { type Notice, readNotices } from './notice-reader.js';

const noticesFolder = join(import.meta.dirname, '../../../../fixtures/notices');

export async function readDemoNotices(): Promise<Notice[]> {
  const file = await readFile(join(noticesFolder, `${demoTender.id}.json`), 'utf8');
  return readNotices(JSON.parse(file));
}

export async function saveDemoTender(db: NodePgDatabase): Promise<void> {
  const { id: tenderId, title, buyer } = demoTender;
  const notices = await readDemoNotices();

  await db.transaction(async (tx) => {
    await tx.insert(tender).values({ id: tenderId, title, buyer }).onConflictDoNothing();
    await tx
      .insert(notice)
      .values(notices.map((item) => ({ ...item, tenderId })))
      .onConflictDoNothing();
    await tx
      .insert(ruleVersion)
      .values(demoRules.map(({ id, ...rule }) => ({ ...rule, ruleId: id, tenderId })))
      .onConflictDoNothing();
  });
}
