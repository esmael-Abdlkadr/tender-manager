import { money } from '@tender/engine';
import { and, asc, eq, getTableColumns, gt, inArray, sql } from 'drizzle-orm';
import type { Transaction } from '../db/database.js';
import { email, endingContract, type EndingContractState } from '../db/schema.js';
import { greetingTopic, shownEmailState } from '../emails/emails.queries.js';
import type { VisitorId } from '../visitors/visitor-id.js';
import type { EndingContractFound } from './pick-ending.js';

export type EndingContractRow = typeof endingContract.$inferSelect;
export type SavedContract = Awaited<ReturnType<typeof listEndingContracts>>[number];

export function listEndingContracts(tx: Transaction, visitorId: VisitorId) {
  return tx
    .select({
      ...getTableColumns(endingContract),
      email: {
        id: email.id,
        subject: email.subject,
        body: email.body,
        state: shownEmailState,
      },
    })
    .from(endingContract)
    .leftJoin(email, eq(email.topic, greetingTopic(endingContract.id)))
    .where(and(eq(endingContract.visitorId, visitorId), gt(endingContract.endsAt, sql`now()`)))
    .orderBy(asc(endingContract.endsAt), asc(endingContract.title));
}

export async function insertEndingContracts(
  tx: Transaction,
  visitorId: VisitorId,
  contracts: readonly EndingContractFound[],
): Promise<EndingContractRow[]> {
  if (contracts.length === 0) {
    return [];
  }
  return tx
    .insert(endingContract)
    .values(
      contracts.map(({ buyer, endsAt, holder, noticeId, pounds, title, words }) => ({
        visitorId,
        noticeId,
        words,
        title,
        buyer,
        holder,
        price: money(pounds),
        endsAt,
      })),
    )
    .onConflictDoNothing()
    .returning();
}

export async function moveContracts(
  tx: Transaction,
  visitorId: VisitorId,
  contractIds: readonly string[],
  from: readonly EndingContractState[],
  state: EndingContractState,
): Promise<EndingContractRow[]> {
  return tx
    .update(endingContract)
    .set({ state })
    .where(
      and(
        eq(endingContract.visitorId, visitorId),
        inArray(endingContract.id, [...contractIds]),
        inArray(endingContract.state, [...from]),
      ),
    )
    .returning();
}

export async function deleteEndingContracts(tx: Transaction, visitorId: VisitorId): Promise<void> {
  await tx.delete(endingContract).where(eq(endingContract.visitorId, visitorId));
}
