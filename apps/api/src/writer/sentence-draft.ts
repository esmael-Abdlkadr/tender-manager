import type { Rule } from '@tender/contract';
import {
  type Check,
  compare,
  type Comparison,
  type Limit,
  money,
  number,
  reword,
  type Source,
  type Sources,
  type Wording,
} from '@tender/engine';
import type { AiFailure, AskAi } from '../ai/ai.service.js';
import type { PromiseDraft, SavedBid, SavedPromise } from '../bids/bids.queries.js';
import { currentWording, readSources } from '../bids/bid-sources.js';
import { findUnproven } from './find-unproven.js';
import { answeredRules, limitsOf, toSentenceInput, toUnprovenInput } from './sentence-input.js';
import { type SentenceAnswer, writeSentence } from './write-sentence.js';

export type DraftResult = { kind: 'written'; draft: PromiseDraft } | AiFailure;

export async function writeDraft(
  ask: AskAi,
  saved: SavedBid,
  promise: SavedPromise,
): Promise<DraftResult> {
  const written = await ask(writeSentence, toSentenceInput(saved, promise));
  if (written.kind !== 'answered') {
    return written;
  }
  const { answer, answeredAt, isSaved, model } = written;

  const wording = toWording(answer, saved, promise);
  const checked = await ask(findUnproven, toUnprovenInput(wording, saved, promise));
  if (checked.kind !== 'answered') {
    return checked;
  }

  return {
    kind: 'written',
    draft: {
      ...wording,
      promiseId: promise.id,
      meaning: answer.meaning,
      unproven: checked.answer.unproven,
      model,
      answeredAt,
      isSavedAnswer: isSaved,
    },
  };
}

export function toWording(answer: SentenceAnswer, saved: SavedBid, promise: SavedPromise): Wording {
  const sources = readSources(saved);
  const rules = answeredRules(saved, promise);
  const { checks } = currentWording(promise);

  const wording: Wording = {
    sentence: answer.sentence.trim(),
    checks: [
      ...checks.flatMap((check) => keepCheck(check, answer, rules)),
      ...rules.flatMap((rule) => toLimitChecks(rule, answer, sources)),
    ],
    sourceVersions: Object.fromEntries(rules.map(({ id, version }) => [id, version])),
  };
  return reword(wording, wording.sentence, sources, saved.notice.publishedAt);
}

function keepCheck(check: Check, answer: SentenceAnswer, rules: readonly Rule[]): Check[] {
  if (check.kind === 'deadline') {
    return [check];
  }
  const { right } = check;
  if (typeof right !== 'string') {
    return [];
  }
  const rule = rules.find(({ id }) => id === right);
  return [{ ...check, isExcused: isExcused(rule, answer) }];
}

function toLimitChecks(rule: Rule, answer: SentenceAnswer, sources: Sources): Comparison[] {
  return limitsOf(rule).map(({ id, limit }) => {
    const factId = answer.limitFacts.find(({ limitId }) => limitId === id)?.factId ?? '';
    return {
      ...toCheck(limit, sources.get(factId)),
      isExcused: isExcused(rule, answer),
    };
  });
}

function toCheck({ amount, operator, subject }: Limit, fact: Source | undefined): Comparison {
  const limit = fact?.value.kind === 'money' ? money(amount) : number(amount);
  return compare(fact?.id ?? subject, operator, limit);
}

function isExcused(rule: Rule | undefined, { usesOtherWay }: SentenceAnswer): boolean {
  return usesOtherWay && Boolean(rule?.otherWay);
}
