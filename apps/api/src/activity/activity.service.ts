import { Injectable } from '@nestjs/common';
import type { ActivityEntry } from '@tender/contract';
import type { SourceVersions } from '@tender/engine';
import { formatValue, type TitledSources, toPlainText } from '@tender/text';
import { readBid, type SavedBid } from '../bids/bids.queries.js';
import { Database, type Transaction } from '../db/database.js';
import { listEmails } from '../emails/emails.queries.js';
import type { SavedRule } from '../tenders/tenders.queries.js';
import type { VisitorId } from '../visitors/visitor-id.js';
import {
  type FactVersionRow,
  listFactVersions,
  listFinishedJobs,
  listNewApprovals,
} from './activity.queries.js';

@Injectable()
export class ActivityService {
  constructor(private readonly database: Database) {}

  list(visitorId: VisitorId, bidId: string): Promise<ActivityEntry[] | null> {
    return this.database.asVisitor(visitorId, async (tx) => {
      const saved = await readBid(tx, visitorId, bidId);
      return saved && this.readEntries(tx, visitorId, saved);
    });
  }

  private async readEntries(
    tx: Transaction,
    visitorId: VisitorId,
    saved: SavedBid,
  ): Promise<ActivityEntry[]> {
    const facts = await listFactVersions(tx, visitorId);
    const approvals = await listNewApprovals(tx, visitorId, saved.id);
    const jobs = await listFinishedJobs(tx, visitorId, saved.id);
    const emails = await listEmails(tx, visitorId, saved.id);
    const now = sourcesAt(saved, facts, {});

    const entries: ActivityEntry[] = [
      ...emails.map(({ createdAt, ...email }): ActivityEntry => ({
        kind: 'email',
        at: createdAt.toISOString(),
        ...email,
      })),
      readNoticeEntry(saved),
      ...readFileEntry(saved),
      ...readRulesEntries(saved),
      ...readFirstDraftEntry(saved),
      ...facts.flatMap((fact) => readFactEntry(fact, facts)),
      ...approvals.map((approval): ActivityEntry => {
        const sources = sourcesAt(saved, facts, approval.sourceVersions);
        return {
          kind: 'approval',
          id: `${approval.promiseId}-${approval.version}`,
          at: approval.approvedAt.toISOString(),
          promise: toPlainText(approval.title, sources),
          sentence: toPlainText(approval.sentence, sources),
        };
      }),
      ...jobs.map(({ finishedAt, id, state, title }): ActivityEntry => ({
        kind: 'sentence',
        id,
        at: finishedAt.toISOString(),
        promise: toPlainText(title, now),
        isWritten: state === 'done',
      })),
    ];
    return entries.toSorted((first, second) => Date.parse(second.at) - Date.parse(first.at));
  }
}

function readNoticeEntry({ fileRules, notice, ruleVersions }: SavedBid): ActivityEntry {
  const isFromFile = ({ ruleId, version }: SavedRule) =>
    fileRules.some((rule) => rule.ruleId === ruleId && rule.version === version);
  return {
    kind: 'notice',
    id: notice.id,
    at: notice.publishedAt.toISOString(),
    url: notice.url,
    changedRules: ruleVersions
      .filter(({ noticeId, version }) => noticeId === notice.id && version > 1)
      .filter((rule) => !isFromFile(rule))
      .map(({ title }) => title),
  };
}

function readFileEntry({ fileCheck, notice }: SavedBid): ActivityEntry[] {
  return fileCheck
    ? [
        {
          kind: 'file',
          id: `${notice.id}-file`,
          at: fileCheck.checkedAt.toISOString(),
          note: fileCheck.note,
        },
      ]
    : [];
}

function readRulesEntries({ fileRules }: SavedBid): ActivityEntry[] {
  const rulesByUse = Map.groupBy(fileRules, ({ noticeId, uploadId }) => `${uploadId}-${noticeId}`);
  return [...rulesByUse].flatMap(([id, [first, ...others]]): ActivityEntry[] =>
    first
      ? [
          {
            kind: 'rules',
            id,
            at: first.usedAt.toISOString(),
            fileName: first.fileName,
            titles: [first, ...others].map(({ title }) => title),
          },
        ]
      : [],
  );
}

function readFirstDraftEntry({ firstDraft }: SavedBid): ActivityEntry[] {
  return firstDraft?.state === 'done' || firstDraft?.state === 'failed'
    ? [
        {
          kind: 'firstDraft',
          id: firstDraft.id,
          at: firstDraft.touchedAt.toISOString(),
          isWritten: firstDraft.state === 'done',
        },
      ]
    : [];
}

function readFactEntry(fact: FactVersionRow, facts: readonly FactVersionRow[]): ActivityEntry[] {
  const { createdAt, factId, title, value, version } = fact;
  const before = facts.find((old) => old.factId === factId && old.version === version - 1);
  return before
    ? [
        {
          kind: 'fact',
          id: `${factId}-${version}`,
          at: createdAt.toISOString(),
          title,
          before: formatValue(before.value),
          after: formatValue(value),
        },
      ]
    : [];
}

function sourcesAt(
  { facts: currentFacts, ruleVersions }: SavedBid,
  facts: readonly FactVersionRow[],
  versions: SourceVersions,
): TitledSources {
  const rules = ruleVersions
    .filter(({ ruleId, version }) => version === (versions[ruleId] ?? version))
    .map((rule) => ({ ...rule, id: rule.ruleId }));
  const oldFacts = facts
    .filter(({ factId, version }) => version === versions[factId])
    .map((fact) => ({ ...fact, id: fact.factId }));
  return new Map([...rules, ...currentFacts, ...oldFacts].map((source) => [source.id, source]));
}
