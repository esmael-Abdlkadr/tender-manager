import type { Quote } from '@tender/contract';
import type { Check, Section, SourceVersions, Value } from '@tender/engine';
import { type SQL, sql } from 'drizzle-orm';
import {
  type AnyPgColumn,
  customType,
  index,
  integer,
  jsonb,
  pgPolicy,
  pgRole,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';

export const appRole = pgRole('tender_app').existing();

const bytea = customType<{ data: Buffer }>({ dataType: () => 'bytea' });

const instant = () => timestamp({ withTimezone: true });

const wording = () => ({
  sentence: text().notNull(),
  checks: jsonb().$type<readonly Check[]>().notNull(),
  sourceVersions: jsonb().$type<SourceVersions>().notNull(),
});

function visibleToOwner(ownerId: AnyPgColumn) {
  const isOwner: SQL = sql`${ownerId} = nullif(current_setting('app.visitor_id', true), '')::uuid`;
  return pgPolicy('visible_to_owner', {
    for: 'all',
    to: appRole,
    using: isOwner,
    withCheck: isOwner,
  });
}

export const tender = pgTable('tender', {
  id: text().primaryKey(),
  title: text().notNull(),
  buyer: text().notNull(),
});

export const notice = pgTable(
  'notice',
  {
    id: text().primaryKey(),
    tenderId: text()
      .notNull()
      .references(() => tender.id),
    url: text().notNull(),
    publishedAt: instant().notNull(),
    closesAt: instant().notNull(),
    sections: jsonb().$type<Section[]>().notNull(),
  },
  (table) => [index().on(table.tenderId, table.publishedAt)],
);

export const ruleVersion = pgTable(
  'rule_version',
  {
    tenderId: text()
      .notNull()
      .references(() => tender.id),
    ruleId: text().notNull(),
    version: integer().notNull(),
    noticeId: text()
      .notNull()
      .references(() => notice.id),
    title: text().notNull(),
    value: jsonb().$type<Value>().notNull(),
    quotes: jsonb().$type<readonly Quote[]>().notNull(),
  },
  (table) => [primaryKey({ columns: [table.tenderId, table.ruleId, table.version] })],
);

export const visitor = pgTable(
  'visitor',
  {
    id: uuid().primaryKey(),
    startedAt: instant().notNull().defaultNow(),
  },
  (table) => [visibleToOwner(table.id)],
);

export const upload = pgTable(
  'upload',
  {
    id: uuid().primaryKey().defaultRandom(),
    visitorId: visitorId(),
    fileName: text().notNull(),
    content: bytea().notNull(),
    byteSize: integer()
      .notNull()
      .generatedAlwaysAs(sql`octet_length(content)`),
    createdAt: instant().notNull().defaultNow(),
    expiresAt: instant()
      .notNull()
      .default(sql`now() + interval '7 days'`),
  },
  (table) => [
    index().on(table.visitorId),
    index().on(table.expiresAt),
    visibleToOwner(table.visitorId),
  ],
);

export const factVersion = pgTable(
  'fact_version',
  {
    visitorId: visitorId(),
    factId: text().notNull(),
    version: integer().notNull(),
    title: text().notNull(),
    value: jsonb().$type<Value>().notNull(),
    createdAt: instant().notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.visitorId, table.factId, table.version] }),
    visibleToOwner(table.visitorId),
  ],
);

export const bid = pgTable(
  'bid',
  {
    id: uuid().primaryKey(),
    visitorId: visitorId(),
    noticeId: text()
      .notNull()
      .references(() => notice.id),
  },
  (table) => [index().on(table.visitorId), visibleToOwner(table.visitorId)],
);

export const bidPromise = pgTable(
  'bid_promise',
  {
    id: uuid().primaryKey(),
    visitorId: visitorId(),
    bidId: uuid()
      .notNull()
      .references(() => bid.id, { onDelete: 'cascade' }),
    key: text().notNull(),
    position: integer().notNull(),
    title: text().notNull(),
  },
  (table) => [unique().on(table.bidId, table.key), visibleToOwner(table.visitorId)],
);

export const approval = pgTable(
  'approval',
  {
    visitorId: visitorId(),
    promiseId: promiseId(),
    version: integer().notNull(),
    ...wording(),
    approvedAt: instant().notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.promiseId, table.version] }),
    index().on(table.visitorId),
    visibleToOwner(table.visitorId),
  ],
);

export const draft = pgTable(
  'draft',
  {
    promiseId: promiseId().primaryKey(),
    visitorId: visitorId(),
    meaning: text().notNull(),
    ...wording(),
    writtenAt: instant().notNull().defaultNow(),
  },
  (table) => [visibleToOwner(table.visitorId)],
);

function visitorId() {
  return uuid()
    .notNull()
    .references(() => visitor.id, { onDelete: 'cascade' });
}

function promiseId() {
  return uuid()
    .notNull()
    .references(() => bidPromise.id, { onDelete: 'cascade' });
}
