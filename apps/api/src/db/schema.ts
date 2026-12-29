import { type SQL, sql } from 'drizzle-orm';
import {
  type AnyPgColumn,
  customType,
  index,
  integer,
  pgPolicy,
  pgRole,
  pgTable,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';

export const appRole = pgRole('tender_app').existing();

const bytea = customType<{ data: Buffer }>({ dataType: () => 'bytea' });

const instant = () => timestamp({ withTimezone: true });

function visibleToOwner(ownerId: AnyPgColumn) {
  const isOwner: SQL = sql`${ownerId} = nullif(current_setting('app.visitor_id', true), '')::uuid`;
  return pgPolicy('visible_to_owner', {
    for: 'all',
    to: appRole,
    using: isOwner,
    withCheck: isOwner,
  });
}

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
    visitorId: uuid()
      .notNull()
      .references(() => visitor.id, { onDelete: 'cascade' }),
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
