import type {
  EmailRecipient,
  EmailState,
  FileReading,
  FirstDraft,
  FoundRule,
  Job,
  OrderAction,
  ShiftAgent,
  ShiftState,
  Passage,
  Quote,
} from '@tender/contract';
import type { Check, Helper, Section, SourceVersions, Value } from '@tender/engine';
import type { Outline } from '../bids/outline.js';
import type { StrictRule } from '../scout/read-rules.js';
import { type SQL, sql } from 'drizzle-orm';
import {
  type AnyPgColumn,
  boolean,
  customType,
  date,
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
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

export type EndingContractState = 'offered' | 'refused' | 'watched' | 'posted';

export const appRole = pgRole('tender_app').existing();

const bytea = customType<{ data: Buffer }>({ dataType: () => 'bytea' });

const instant = () => timestamp({ withTimezone: true });

const wording = () => ({
  sentence: text().notNull(),
  checks: jsonb().$type<readonly Check[]>().notNull(),
  sourceVersions: jsonb().$type<SourceVersions>().notNull(),
});

const ruleText = () => ({
  title: text().notNull(),
  value: jsonb().$type<Value>().notNull(),
  quotes: jsonb().$type<readonly Quote[]>().notNull(),
  otherWay: jsonb().$type<Passage>(),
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
  checkedAt: instant(),
  latestNoticeId: text(),
  latestNoticeAt: instant(),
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
    ...ruleText(),
  },
  (table) => [primaryKey({ columns: [table.tenderId, table.ruleId, table.version] })],
);

export const foundTender = pgTable(
  'found_tender',
  {
    id: text().primaryKey(),
    noticeId: text().notNull(),
    title: text().notNull(),
    buyer: text().notNull(),
    description: text().notNull(),
    publishedAt: instant().notNull(),
    closesAt: instant().notNull(),
    startsAt: instant(),
    value: jsonb().$type<Value>(),
    hasVat: boolean().notNull(),
    sections: jsonb().$type<Section[]>().notNull(),
    rules: jsonb().$type<readonly StrictRule[]>(),
    readTries: integer().notNull().default(0),
    isCancelled: boolean().notNull().default(false),
    announcedAt: instant(),
  },
  (table) => [index().on(table.closesAt)],
);

export const scoutRun = pgTable('scout_run', {
  readUntil: instant().primaryKey(),
  readNotices: integer().notNull(),
  finishedAt: instant().notNull().defaultNow(),
});

export const aiAnswer = pgTable('ai_answer', {
  key: text().primaryKey(),
  task: text().notNull(),
  taskVersion: integer().notNull(),
  model: text().notNull(),
  answer: jsonb().$type<unknown>().notNull(),
  answeredAt: instant().notNull(),
});

export const contractSearch = pgTable(
  'contract_search',
  {
    keyword: text().notNull(),
    maximumPounds: integer().notNull(),
    since: date().notNull(),
    until: date().notNull(),
    contracts: jsonb().$type<unknown>().notNull(),
    total: integer().notNull(),
    readAt: instant().notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.keyword, table.maximumPounds, table.since, table.until] }),
  ],
);

const dailyUsage = () => ({
  day: date().notNull(),
  spender: text().notNull(),
  calls: integer().notNull(),
});

export const aiUsage = pgTable('ai_usage', dailyUsage(), (table) => [
  primaryKey({ columns: [table.day, table.spender] }),
]);

export const emailUsage = pgTable('email_usage', dailyUsage(), (table) => [
  primaryKey({ columns: [table.day, table.spender] }),
]);

export const visitor = pgTable(
  'visitor',
  {
    id: uuid().primaryKey(),
    startedAt: instant().notNull().defaultNow(),
    worksAlone: boolean().notNull().default(false),
  },
  (table) => [visibleToOwner(table.id)],
);

export const goal = pgTable(
  'goal',
  {
    visitorId: visitorId().primaryKey(),
    about: text().notNull().default(''),
    words: text().notNull(),
    maximumPounds: integer().notNull(),
  },
  (table) => [visibleToOwner(table.visitorId)],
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

export const fileReading = pgTable(
  'file_reading',
  {
    uploadId: uuid()
      .primaryKey()
      .references(() => upload.id, { onDelete: 'cascade' }),
    visitorId: visitorId(),
    noticeId: text()
      .notNull()
      .references(() => notice.id),
    state: text().$type<FileReading['state']>().notNull().default('reading'),
    failure: text().$type<FileReading['failure']>(),
    readPages: integer().notNull().default(0),
    pageCount: integer().notNull().default(0),
    rules: jsonb().$type<readonly FoundRule[]>().notNull().default([]),
    startedAt: instant().notNull().defaultNow(),
  },
  (table) => [index().on(table.visitorId), visibleToOwner(table.visitorId)],
);

export const factVersion = pgTable(
  'fact_version',
  {
    visitorId: visitorId(),
    factId: text().notNull(),
    version: integer().notNull(),
    title: text().notNull(),
    value: jsonb().$type<Value>().notNull(),
    isPrivate: boolean().notNull(),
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
    round: integer().notNull().default(1),
    startedAt: instant().notNull().defaultNow(),
    stoppedAt: instant(),
  },
  (table) => [index().on(table.visitorId), visibleToOwner(table.visitorId)],
);

export const bidFactVersion = pgTable(
  'bid_fact_version',
  {
    visitorId: visitorId(),
    bidId: bidId(),
    factId: text().notNull(),
    version: integer().notNull(),
    title: text().notNull(),
    value: jsonb().$type<Value>().notNull(),
    createdAt: instant().notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.bidId, table.factId, table.version] }),
    index().on(table.visitorId),
    visibleToOwner(table.visitorId),
  ],
);

export const helperQuestion = pgTable(
  'helper_question',
  {
    id: uuid().primaryKey().defaultRandom(),
    visitorId: visitorId(),
    bidId: bidId(),
    helper: text().$type<Exclude<Helper, 'us'>>().notNull(),
    sourceId: text().notNull(),
    title: text().notNull(),
    value: jsonb().$type<Value>().notNull(),
    isAgreed: boolean(),
    offer: jsonb().$type<Value>(),
    answer: text(),
    askedAt: instant().notNull().defaultNow(),
    remindedAt: instant(),
    answeredAt: instant(),
    gaveUpAt: instant(),
  },
  (table) => [
    index().on(table.visitorId),
    index().on(table.bidId),
    visibleToOwner(table.visitorId),
  ],
);

export const proofRequest = pgTable(
  'proof_request',
  {
    id: uuid().primaryKey().defaultRandom(),
    visitorId: visitorId(),
    askedAt: instant().notNull().defaultNow(),
    remindedAt: instant(),
  },
  (table) => [index().on(table.visitorId), visibleToOwner(table.visitorId)],
);

export const objection = pgTable(
  'objection',
  {
    id: uuid().primaryKey().defaultRandom(),
    visitorId: visitorId(),
    bidId: bidId(),
    promiseId: promiseId(),
    reason: text().notNull(),
    quote: text().notNull(),
    isFixed: boolean().notNull().default(false),
    createdAt: instant().notNull().defaultNow(),
  },
  (table) => [
    index().on(table.visitorId),
    index().on(table.promiseId),
    visibleToOwner(table.visitorId),
  ],
);

export const shift = pgTable(
  'shift',
  {
    id: uuid().primaryKey().defaultRandom(),
    visitorId: visitorId(),
    state: text().$type<ShiftState>().notNull().default('working'),
    order: text(),
    answer: text(),
    actions: jsonb().$type<readonly OrderAction[]>(),
    isAccepted: boolean(),
    startedAt: instant().notNull().defaultNow(),
    touchedAt: instant().notNull().defaultNow(),
  },
  (table) => [
    index().on(table.visitorId),
    uniqueIndex('one_open_shift')
      .on(table.visitorId)
      .where(sql`${table.state} = 'working'`),
    visibleToOwner(table.visitorId),
  ],
);

export const shiftStep = pgTable(
  'shift_step',
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    visitorId: visitorId(),
    shiftId: uuid()
      .notNull()
      .references(() => shift.id, { onDelete: 'cascade' }),
    bidId: uuid().references(() => bid.id, { onDelete: 'set null' }),
    agent: text().$type<ShiftAgent>().notNull(),
    words: text().notNull(),
    detail: text(),
    at: instant().notNull().defaultNow(),
  },
  (table) => [
    index().on(table.visitorId),
    index().on(table.shiftId),
    visibleToOwner(table.visitorId),
  ],
);

export const firstDraft = pgTable(
  'first_draft',
  {
    id: uuid().primaryKey(),
    visitorId: visitorId(),
    bidId: bidId().unique(),
    state: text().$type<FirstDraft['state']>().notNull().default('writing'),
    failure: text().$type<FirstDraft['failure']>(),
    touchedAt: instant().notNull().defaultNow(),
  },
  (table) => [index().on(table.visitorId), visibleToOwner(table.visitorId)],
);

export const fileCheck = pgTable(
  'file_check',
  {
    visitorId: visitorId(),
    bidId: bidId(),
    noticeId: text()
      .notNull()
      .references(() => notice.id),
    note: text().notNull(),
    checkedAt: instant().notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.bidId, table.noticeId] }),
    index().on(table.visitorId),
    visibleToOwner(table.visitorId),
  ],
);

export const fileRule = pgTable(
  'file_rule',
  {
    visitorId: visitorId(),
    bidId: bidId(),
    noticeId: text()
      .notNull()
      .references(() => notice.id),
    ruleId: text().notNull(),
    version: integer().notNull(),
    ...ruleText(),
    uploadId: uuid().notNull(),
    fileName: text().notNull(),
    isAnswer: boolean().notNull().default(false),
    usedAt: instant().notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.bidId, table.ruleId, table.version] }),
    index().on(table.visitorId),
    visibleToOwner(table.visitorId),
  ],
);

export const bidPromise = pgTable(
  'bid_promise',
  {
    id: uuid().primaryKey(),
    visitorId: visitorId(),
    bidId: bidId(),
    key: text().notNull(),
    position: integer().notNull(),
    title: text().notNull(),
    outline: jsonb().$type<Outline>(),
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
    unproven: jsonb().$type<readonly string[]>().notNull(),
    model: text().notNull(),
    answeredAt: instant().notNull(),
    isSavedAnswer: boolean().notNull(),
  },
  (table) => [visibleToOwner(table.visitorId)],
);

export const job = pgTable(
  'job',
  {
    id: uuid().primaryKey().defaultRandom(),
    visitorId: visitorId(),
    promiseId: promiseId(),
    state: text().$type<Job['state']>().notNull().default('waiting'),
    failure: text().$type<Job['failure']>(),
    tries: integer().notNull().default(1),
    createdAt: instant().notNull().defaultNow(),
    touchedAt: instant().notNull().defaultNow(),
  },
  (table) => [
    index().on(table.visitorId),
    uniqueIndex('one_open_job')
      .on(table.promiseId)
      .where(sql`${table.state} not in ('done', 'failed')`),
    visibleToOwner(table.visitorId),
  ],
);

export const endingContract = pgTable(
  'ending_contract',
  {
    id: uuid().primaryKey().defaultRandom(),
    visitorId: visitorId(),
    noticeId: text().notNull(),
    words: text().notNull(),
    title: text().notNull(),
    buyer: text().notNull(),
    holder: text().notNull(),
    price: jsonb().$type<Value>().notNull(),
    endsAt: instant().notNull(),
    state: text().$type<EndingContractState>().notNull().default('offered'),
    createdAt: instant().notNull().defaultNow(),
  },
  (table) => [
    unique('contract_once_for_each_visitor').on(table.visitorId, table.noticeId),
    visibleToOwner(table.visitorId),
  ],
);

export const email = pgTable(
  'email',
  {
    id: uuid().primaryKey().defaultRandom(),
    visitorId: uuid().references(() => visitor.id, { onDelete: 'cascade' }),
    bidId: uuid().references(() => bid.id, { onDelete: 'cascade' }),
    topic: text().unique(),
    recipient: text().$type<EmailRecipient>().notNull().default('team'),
    subject: text().notNull(),
    body: text().notNull(),
    state: text().$type<EmailState>().notNull().default('waiting'),
    createdAt: instant().notNull().defaultNow(),
    touchedAt: instant().notNull().defaultNow(),
  },
  (table) => [
    index().on(table.bidId),
    visibleToOwner(table.visitorId),
    pgPolicy('visible_to_guard', {
      for: 'all',
      to: appRole,
      using: sql`${table.visitorId} is null`,
      withCheck: sql`${table.visitorId} is null`,
    }),
  ],
);

function visitorId() {
  return uuid()
    .notNull()
    .references(() => visitor.id, { onDelete: 'cascade' });
}

function bidId() {
  return uuid()
    .notNull()
    .references(() => bid.id, { onDelete: 'cascade' });
}

function promiseId() {
  return uuid()
    .notNull()
    .references(() => bidPromise.id, { onDelete: 'cascade' });
}
