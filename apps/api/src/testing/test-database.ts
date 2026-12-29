import { randomUUID } from 'node:crypto';
import { Client } from 'pg';
import type { TestProject } from 'vitest/node';
import { prepareDatabase } from '../db/prepare-database.js';

export type DatabaseUrls = { owner: string; app: string; empty: string };

const ownerUrl =
  process.env.DATABASE_OWNER_URL ?? 'postgres://postgres:postgres@localhost:54317/tender';
const appUrl =
  process.env.DATABASE_URL ?? 'postgres://tender_app:local-app-password@localhost:54317/tender';

export default async function setup(project: TestProject): Promise<() => Promise<void>> {
  const migrated = `test_${randomUUID()}`;
  const empty = `test_${randomUUID()}`;
  const databaseUrls = {
    owner: withDatabase(ownerUrl, migrated),
    app: withDatabase(appUrl, migrated),
    empty: withDatabase(appUrl, empty),
  };

  await asOwner(`create database "${migrated}"`, `create database "${empty}"`);
  await prepareDatabase(databaseUrls.owner, databaseUrls.app);
  project.provide('databaseUrls', databaseUrls);

  return () =>
    asOwner(`drop database "${migrated}" with (force)`, `drop database "${empty}" with (force)`);
}

function withDatabase(url: string, name: string): string {
  return Object.assign(new URL(url), { pathname: name }).href;
}

async function asOwner(...statements: string[]): Promise<void> {
  const owner = new Client({ connectionString: ownerUrl });
  await owner.connect();
  try {
    for (const statement of statements) {
      await owner.query(statement);
    }
  } finally {
    await owner.end();
  }
}
