import { reword } from '@tender/engine';
import { formatValue, toPlainText } from '@tender/text';
import type { AiFailure, AskAi } from '../ai/ai.service.js';
import type { PromiseDraft, SavedBid, SavedPromise } from '../bids/bids.queries.js';
import { currentWording, readSources, readTitledSources } from '../bids/bid-sources.js';
import { answeredRules, findChecks, publicFacts, toNamed } from '../writer/sentence-input.js';
import {
  findUnprovenAnswers,
  type UnprovenAnswersInput,
  unprovenWords,
} from './find-unproven-answers.js';
import { type AnswersInput, writeAnswers, type WrittenAnswers } from './write-answers.js';

const sentenceCutter = new Intl.Segmenter('en', { granularity: 'sentence' });

export type AnswersResult =
  { kind: 'written'; drafts: PromiseDraft[]; unanswered: SavedPromise[] } | AiFailure;

type WrittenResult = { answer: WrittenAnswers; answeredAt: Date; isSaved: boolean; model: string };

type Answer = Pick<PromiseDraft, 'sentence' | 'checks' | 'sourceVersions' | 'meaning'> & {
  promise: SavedPromise;
};

export async function draftAnswers(ask: AskAi, saved: SavedBid): Promise<AnswersResult> {
  const promises = saved.promises.filter(({ approval, draft }) => !approval && !draft);
  const written = await ask(writeAnswers, toAnswersInput(saved, promises));
  if (written.kind !== 'answered') {
    return written;
  }

  return checkAnswers(ask, saved, promises, written);
}

export async function checkAnswers(
  ask: AskAi,
  saved: SavedBid,
  promises: readonly SavedPromise[],
  written: WrittenResult,
): Promise<AnswersResult> {
  const answers = promises.flatMap((promise) => readAnswer(written.answer, saved, promise));
  const answered = new Set(answers.map(({ promise }) => promise.id));
  const unanswered = promises.filter(({ id }) => !answered.has(id));
  if (answers.length === 0) {
    return { kind: 'written', drafts: [], unanswered };
  }
  const checked = await ask(findUnprovenAnswers, toUnprovenAnswersInput(saved, answers));
  if (checked.kind !== 'answered') {
    return checked;
  }

  const { answeredAt, isSaved, model } = written;
  return {
    kind: 'written',
    unanswered,
    drafts: answers.map(({ promise, ...answer }) => ({
      ...answer,
      promiseId: promise.id,
      unproven: unprovenWords(checked.answer, promise.key),
      model,
      answeredAt,
      isSavedAnswer: isSaved,
    })),
  };
}

export function toAnswersInput(saved: SavedBid, promises: readonly SavedPromise[]): AnswersInput {
  return {
    questions: promises.map((promise) => ({
      id: promise.key,
      question: promise.outline?.question ?? promise.title,
      rules: answeredRules(saved, promise).map((rule) => ({
        ...toNamed(rule),
        quotes: rule.quotes.map(({ text }) => text),
      })),
    })),
    facts: publicFacts(saved).map(toNamed),
  };
}

function readAnswer({ answers }: WrittenAnswers, saved: SavedBid, promise: SavedPromise): Answer[] {
  const sources = readSources(saved);
  return answers
    .filter(({ questionId, sentence }) => questionId === promise.key && sentence !== '')
    .map(({ meaning, sentence }) => ({
      ...reword(currentWording(promise), sentence, sources, saved.notice.publishedAt),
      meaning,
      promise,
    }));
}

function toUnprovenAnswersInput(saved: SavedBid, answers: readonly Answer[]): UnprovenAnswersInput {
  const sources = readTitledSources(saved);
  return {
    answers: answers.map(({ promise, sentence }) => ({
      questionId: promise.key,
      sentences: splitText(toPlainText(sentence, sources)),
    })),
    facts: publicFacts(saved).map(({ id, title, value }) => ({
      id,
      title,
      value: formatValue(value),
    })),
    passedChecks: answers.flatMap((answer) => findChecks(answer, saved, ['passed'])),
  };
}

export function splitText(words: string): string[] {
  return Array.from(sentenceCutter.segment(words), ({ segment }) => segment.trim()).filter(Boolean);
}
