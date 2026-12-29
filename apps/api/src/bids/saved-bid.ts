import type { Bid, BidPromise } from '@tender/contract';
import {
  bidReadiness,
  compareSections,
  findFileNews,
  promiseStatus,
  type SectionChange,
  type Sources,
  type Wording,
} from '@tender/engine';
import { type EmailText, writeBuyerQuestion } from '@tender/text';
import { messageSectionId, noticeUrl, questionDaySectionId } from '../tenders/notice-reader.js';
import type { TenderAtNotice } from '../tenders/tenders.queries.js';
import { readRescue } from './bid-rescue.js';
import {
  currentWording,
  isExample,
  isFirstDraftOpen,
  readRules,
  readSources,
} from './bid-sources.js';
import type { SavedBid, SavedPromise } from './bids.queries.js';

export function toBid(saved: SavedBid): Bid {
  const { id, round, tender, notice, facts } = saved;
  const sources = readSources(saved);
  const rules = readRules(saved);
  const promises = saved.promises.map((promise) =>
    checkPromise(promise, sources, notice.publishedAt),
  );
  const newerNotice = isFirstDraftOpen(saved) ? null : findNewerNotice(saved);
  const fileNews = readFileNews(saved);

  return {
    id,
    round,
    title: tender.title,
    buyer: tender.buyer,
    notice: {
      id: notice.id,
      url: notice.url,
      publishedAt: notice.publishedAt.toISOString(),
      closesAt: notice.closesAt.toISOString(),
    },
    isExample: isExample(saved),
    isStopped: saved.stoppedAt !== null,
    firstDraft: readFirstDraft(saved),
    readiness: bidReadiness({
      promises,
      ruleIds: rules.map((rule) => rule.id),
      hasUnreadFile: fileNews?.check === null,
      hasNewerNotice: newerNotice !== null,
    }),
    watch: { checkedAt: tender.checkedAt?.toISOString() ?? null, newerNotice },
    fileNews,
    buyerQuestion: fileNews && readBuyerQuestion(saved, fileNews.quotes),
    unexplainedChanges: findUnexplainedChanges(saved),
    rules,
    facts,
    promises,
    rescue: readRescue(saved),
    questions: saved.questions.map(
      ({ askedAt, helper, id: questionId, isAgreed, sourceId, title, value }) => ({
        id: questionId,
        helper,
        sourceId,
        title,
        value,
        isAgreed,
        askedAt: askedAt.toISOString(),
      }),
    ),
    objections: readObjections(saved),
  };
}

function readObjections({ objections, promises }: SavedBid): Bid['objections'] {
  const keys = new Map(promises.map(({ id, key }) => [id, key]));
  return objections.map(({ id, isFixed, promiseId, quote, reason }) => ({
    id,
    promiseId: keys.get(promiseId) ?? '',
    reason,
    quote,
    isFixed,
  }));
}

function readFirstDraft({ firstDraft, previousNotice }: SavedBid): Bid['firstDraft'] {
  return firstDraft && !previousNotice
    ? { state: firstDraft.state, failure: firstDraft.failure }
    : null;
}

function findNewerNotice({
  nextNotice,
  notice,
  tender: { latestNoticeId, latestNoticeAt },
}: SavedBid): Bid['watch']['newerNotice'] {
  const id = nextNotice?.id ?? latestNoticeId;
  const publishedAt = nextNotice?.publishedAt ?? latestNoticeAt;

  return id && publishedAt && publishedAt > notice.publishedAt
    ? {
        id,
        url: noticeUrl(id),
        publishedAt: publishedAt.toISOString(),
        isRead: nextNotice !== null,
      }
    : null;
}

function readFileNews(saved: SavedBid): Bid['fileNews'] {
  const { fileCheck, notice } = saved;
  const message = notice.sections.find(({ id }) => id === messageSectionId);
  const quotes = findFileNews(message?.text ?? '');
  return quotes.length === 0
    ? null
    : {
        quotes,
        check: fileCheck
          ? { note: fileCheck.note, checkedAt: fileCheck.checkedAt.toISOString() }
          : readFileUse(saved),
      };
}

function readFileUse({ fileRules, notice }: SavedBid): NonNullable<Bid['fileNews']>['check'] {
  const used = fileRules.filter(({ isAnswer, noticeId }) => !isAnswer && noticeId === notice.id);
  const [first] = used;
  if (!first) {
    return null;
  }
  const fileNames = [...new Set(used.map(({ fileName }) => fileName))];
  const titles = used.map(({ title }) => title);
  return {
    note: `You used rules from ${fileNames.join(' and ')}: ${titles.join(', ')}.`,
    checkedAt: first.usedAt.toISOString(),
  };
}

export function writeQuestion(
  { notice, tender }: SavedBid,
  fileNews: readonly string[],
): EmailText {
  return writeBuyerQuestion({
    tender: tender.title,
    noticeId: notice.id,
    closesAt: notice.closesAt.toISOString(),
    fileNews: fileNews[0] ?? '',
  });
}

function readBuyerQuestion(
  saved: SavedBid,
  fileNews: readonly string[],
): NonNullable<Bid['buyerQuestion']> {
  const { buyerQuestion, notice } = saved;
  const lastDay = notice.sections.find(({ id }) => id === questionDaySectionId);
  return {
    text: buyerQuestion?.text ?? writeQuestion(saved, fileNews).body,
    lastDay: lastDay ? new Date(lastDay.text).toISOString() : null,
    askedAt: buyerQuestion?.askedAt.toISOString() ?? null,
  };
}

function checkPromise(promise: SavedPromise, sources: Sources, now: Date): BidPromise {
  const { key, title, approval, draft, job, outline } = promise;
  const wording = onlyWording(currentWording(promise));

  return {
    id: key,
    title,
    question: outline?.question ?? null,
    status: promiseStatus({ wording, isApproved: approval !== null }, sources, now),
    approvalVersion: approval?.version ?? 0,
    wording,
    job: job && { id: job.id, state: job.state, failure: job.failure },
    draft: draft && {
      ...onlyWording(draft),
      meaning: draft.meaning,
      unproven: draft.unproven,
      model: draft.model,
      answeredAt: draft.answeredAt.toISOString(),
      isSavedAnswer: draft.isSavedAnswer,
    },
  };
}

function onlyWording({ sentence, checks, sourceVersions }: Wording): Wording {
  return { sentence, checks, sourceVersions };
}

function findUnexplainedChanges({
  notice,
  previousNotice,
  ruleVersions,
}: TenderAtNotice): SectionChange[] {
  if (!previousNotice) {
    return [];
  }
  const explained = new Set(
    ruleVersions
      .filter(({ noticeId }) => noticeId === notice.id)
      .flatMap(({ quotes }) => quotes.map(({ sectionId }) => sectionId)),
  );
  return compareSections(previousNotice.sections, notice.sections).filter(
    ({ id }) => !explained.has(id),
  );
}
