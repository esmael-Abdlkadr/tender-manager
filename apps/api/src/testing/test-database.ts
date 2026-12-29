import { randomUUID } from 'node:crypto';
import { Client } from 'pg';
import type { TestProject } from 'vitest/node';
import { prepareDatabase } from '../db/prepare-database.js';

export type TestDatabase = {
  owner: string;
  app: string;
  drop: () => Promise<void>;
  forgetAiAnswers: () => Promise<void>;
};
export type SharedDatabases = { owner: string; app: string; empty: string; template: string };

const ownerUrl =
  process.env.DATABASE_OWNER_URL ?? 'postgres://postgres:postgres@127.0.0.1:54317/tender';
const appUrl =
  process.env.DATABASE_URL ?? 'postgres://tender_app:local-app-password@127.0.0.1:54317/tender';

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
  const owner = withDatabase(ownerUrl, name);
  return {
    owner,
    app: withDatabase(appUrl, name),
    drop: () => dropDatabase(name),
    forgetAiAnswers: () => runIn(owner, 'delete from ai_answer'),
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

function asOwner(statement: string): Promise<void> {
  return runIn(ownerUrl, statement);
}

export async function runIn(
  databaseUrl: string,
  statement: string,
  values: readonly string[] = [],
): Promise<void> {
  const client = new Client({ connectionString: databaseUrl });
  await client.connect();
  try {
    await client.query(statement, [...values]);
  } finally {
    await client.end();
  }
}
