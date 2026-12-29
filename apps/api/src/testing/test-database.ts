import { randomUUID } from 'node:crypto';
import { Client } from 'pg';
import type { TestProject } from 'vitest/node';
import { prepareDatabase } from '../db/prepare-database.js';

export type TestDatabase = { owner: string; app: string; drop: () => Promise<void> };
export type SharedDatabases = { owner: string; app: string; empty: string; template: string };

const ownerUrl =
  process.env.DATABASE_OWNER_URL ?? 'postgres://postgres:postgres@localhost:54317/tender';
const appUrl =
  process.env.DATABASE_URL ?? 'postgres://tender_app:local-app-password@localhost:54317/tender';

export default async function setup(project: TestProject): Promise<() => Promise<void>> {
  const template = newName();
  await asOwner(`create database "${template}"`);
  await prepareDatabase(withDatabase(ownerUrl, template), withDatabase(appUrl, template));

  const shared = await createTestDatabase(template);
  const empty = newName();
  await asOwner(`create database "${empty}"`);
  project.provide('databases', {
    owner: shared.owner,
    app: shared.app,
    empty: withDatabase(appUrl, empty),
    template,
  });

  return async () => {
    await shared.drop();
    await dropDatabase(empty);
    await dropDatabase(template);
  };
}

export async function createTestDatabase(template: string): Promise<TestDatabase> {
  const name = newName();
  await asOwner(`create database "${name}" template "${template}"`);
  return {
    owner: withDatabase(ownerUrl, name),
    app: withDatabase(appUrl, name),
    drop: () => dropDatabase(name),
  };
}

function newName(): string {
  return `test_${randomUUID()}`;
}

function dropDatabase(name: string): Promise<void> {
  return asOwner(`drop database "${name}" with (force)`);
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
