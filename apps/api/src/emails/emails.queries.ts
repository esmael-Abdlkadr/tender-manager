import type { EmailRecipient, EmailState } from '@tender/contract';
import type { EmailText } from '@tender/text';
import {
  type AnyColumn,
  and,
  desc,
  eq,
  gt,
  inArray,
  isNull,
  lt,
  or,
  type SQL,
  sql,
} from 'drizzle-orm';
import { takeOneOfToday } from '../db/daily-limit.js';
import type { Transaction } from '../db/database.js';
import { email, emailUsage } from '../db/schema.js';
import type { VisitorId } from '../visitors/visitor-id.js';

export type Sender = VisitorId | 'guard';

export type TakenEmail = EmailText & { id: string };

export type SavedEmail = TakenEmail & {
  recipient: EmailRecipient;
  state: EmailState;
  createdAt: Date;
};

export type SavedQuestion = { text: string; askedAt: Date };

type QuestionPlace = { bidId: string; noticeId: string };

const greetingStart = 'greeting-';
const emailsPerDay = { spender: 10, app: 30 };
const isSilent = lt(email.touchedAt, sql`now() - interval '60 seconds'`);
const isNotSent = or(
  inArray(email.state, ['unsure', 'failed', 'limitReached', 'notConnected']),
  and(inArray(email.state, ['waiting', 'sending']), isSilent),
);
const isWaiting = eq(email.state, 'waiting');
const isRefusedAlert = and(
  inArray(email.state, ['failed', 'limitReached']),
  lt(email.touchedAt, sql`now() - interval '10 minutes'`),
  gt(email.createdAt, sql`now() - interval '3 days'`),
);

export const shownEmailState = sql<EmailState>`
  case
    when ${email.state} = 'sending' and ${isSilent} then 'unsure'
    when ${email.state} = 'waiting' and ${isSilent} then 'failed'
    else ${email.state}
  end`;

export async function insertBidEmail(
  tx: Transaction,
  visitorId: VisitorId,
  bidId: string,
  text: EmailText,
): Promise<void> {
  await tx.insert(email).values({ ...text, visitorId, bidId });
}

export async function insertReportEmail(
  tx: Transaction,
  visitorId: VisitorId,
  text: EmailText,
): Promise<void> {
  await tx.insert(email).values({ ...text, visitorId });
}

export async function insertRequestEmail(
  tx: Transaction,
  visitorId: VisitorId,
  bidId: string,
  recipient: EmailRecipient,
  text: EmailText,
): Promise<void> {
  await tx.insert(email).values({ ...text, visitorId, bidId, recipient });
}

export async function insertBuyerQuestion(
  tx: Transaction,
  visitorId: VisitorId,
  place: QuestionPlace,
  text: EmailText,
): Promise<void> {
  const { bidId } = place;
  await tx
    .insert(email)
    .values({ ...text, visitorId, bidId, recipient: 'buyer', topic: questionTopic(place) });
}

export async function findBuyerQuestion(
  tx: Transaction,
  visitorId: VisitorId,
  place: QuestionPlace,
): Promise<SavedQuestion | null> {
  const [question] = await tx
    .select({ text: email.body, askedAt: email.createdAt })
    .from(email)
    .where(and(isFrom(visitorId), eq(email.topic, questionTopic(place))));
  return question ?? null;
}

export async function insertGreetingEmail(
  tx: Transaction,
  visitorId: VisitorId,
  contractId: string,
  text: EmailText,
): Promise<void> {
  await tx
    .insert(email)
    .values({ ...text, visitorId, recipient: 'buyer', topic: greetingTopic(contractId) });
}

export async function insertGuardEmail(
  tx: Transaction,
  topic: string,
  text: EmailText,
): Promise<boolean> {
  const { rowCount } = await tx
    .insert(email)
    .values({ ...text, topic })
    .onConflictDoNothing();
  return rowCount === 1;
}

export function takeWaitingEmails(tx: Transaction, sender: Sender): Promise<TakenEmail[]> {
  return takeEmails(tx, sender, sender === 'guard' ? or(isWaiting, isRefusedAlert) : isWaiting);
}

export async function takeUnsentEmail(
  tx: Transaction,
  sender: Sender,
  emailId: string,
): Promise<TakenEmail | null> {
  const [taken] = await takeEmails(tx, sender, and(eq(email.id, emailId), isNotSent));
  return taken ?? null;
}

export async function saveEmailState(
  tx: Transaction,
  sender: Sender,
  emailId: string,
  state: EmailState,
): Promise<void> {
  await tx
    .update(email)
    .set({ state, touchedAt: sql`now()` })
    .where(and(isFrom(sender), eq(email.id, emailId), eq(email.state, 'sending')));
}

export function takeOneEmailOfToday(tx: Transaction, sender: Sender): Promise<boolean> {
  return takeOneOfToday(tx, emailUsage, sender, emailsPerDay);
}

export async function listEmails(
  tx: Transaction,
  visitorId: VisitorId,
  bidId: string,
): Promise<SavedEmail[]> {
  return tx
    .select({
      id: email.id,
      recipient: email.recipient,
      subject: email.subject,
      body: email.body,
      createdAt: email.createdAt,
      state: shownEmailState,
    })
    .from(email)
    .where(and(isFrom(visitorId), eq(email.bidId, bidId)))
    .orderBy(desc(email.createdAt));
}

function takeEmails(
  tx: Transaction,
  sender: Sender,
  condition: SQL | undefined,
): Promise<TakenEmail[]> {
  return tx
    .update(email)
    .set({ state: 'sending', touchedAt: sql`now()` })
    .where(and(isFrom(sender), condition))
    .returning({ id: email.id, subject: email.subject, body: email.body });
}

export function greetingTopic(contractId: string | AnyColumn): SQL<string> {
  return sql<string>`${greetingStart}::text || ${contractId}::text`;
}

function questionTopic({ bidId, noticeId }: QuestionPlace): string {
  return `question-${bidId}-${noticeId}`;
}

function isFrom(sender: Sender): SQL {
  return sender === 'guard' ? isNull(email.visitorId) : eq(email.visitorId, sender);
}
