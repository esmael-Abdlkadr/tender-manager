import { reword } from '@tender/engine';
import type { AiFailure, AskAi } from '../ai/ai.service.js';
import type { PromiseDraft, SavedBid, SavedPromise } from '../bids/bids.queries.js';
import { currentWording, readSources } from '../bids/saved-bid.js';
import {
  answeredRules,
  fillPlaces,
  findChecks,
  publicFacts,
  toNamed,
} from '../writer/sentence-input.js';
import { writeValue } from '../ai/value-text.js';
import { findUnprovenAnswers, type UnprovenAnswersInput } from './find-unproven-answers.js';
import { type AnswersInput, writeAnswers, type WrittenAnswers } from './write-answers.js';

export type AnswersResult = { kind: 'written'; drafts: PromiseDraft[] } | AiFailure;

type Answer = Pick<PromiseDraft, 'sentence' | 'checks' | 'sourceVersions' | 'meaning'> & {
  promise: SavedPromise;
};

export async function draftAnswers(ask: AskAi, saved: SavedBid): Promise<AnswersResult> {
  const promises = saved.promises.filter(({ approval }) => approval === null);
  const written = await ask(writeAnswers, toAnswersInput(saved, promises));
  if (written.kind !== 'answered') {
    return written;
  }

  const answers = promises.flatMap((promise) => readAnswer(written.answer, saved, promise));
  const checked = await ask(findUnprovenAnswers, toUnprovenAnswersInput(saved, answers));
  if (checked.kind !== 'answered') {
    return checked;
  }

  const { answeredAt, isSaved, model } = written;
  return {
    kind: 'written',
    drafts: answers.map(({ promise, ...answer }) => ({
      ...answer,
      promiseId: promise.id,
      unproven: checked.answer.unproven
        .filter(({ questionId }) => questionId === promise.key)
        .map(({ words }) => words),
      model,
      answeredAt,
      isSavedAnswer: isSaved,
    })),
  };
}

function toAnswersInput(saved: SavedBid, promises: readonly SavedPromise[]): AnswersInput {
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
    .filter(({ questionId }) => questionId === promise.key)
    .map(({ meaning, sentence }) => ({
      ...reword(currentWording(promise), sentence.trim(), sources, saved.notice.publishedAt),
      meaning,
      promise,
    }));
}

function toUnprovenAnswersInput(saved: SavedBid, answers: readonly Answer[]): UnprovenAnswersInput {
  const sources = readSources(saved);
  return {
    answers: answers.map(({ promise, sentence }) => ({
      questionId: promise.key,
      text: fillPlaces(sentence, sources),
    })),
    facts: publicFacts(saved).map(({ title, value }) => ({ title, value: writeValue(value) })),
    passedChecks: answers.flatMap((answer) => findChecks(answer, saved, ['passed'])),
  };
}
