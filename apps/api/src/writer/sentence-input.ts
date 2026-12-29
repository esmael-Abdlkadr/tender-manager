import type { Fact, Rule } from '@tender/contract';
import {
  type CheckResult,
  type Comparison,
  type Limit,
  runCheck,
  type Sources,
  sourcesOf,
  sourcesOfCheck,
  splitSentence,
  type Value,
  type Wording,
} from '@tender/engine';
import { writeValue } from '../ai/value-text.js';
import type { SavedBid, SavedPromise } from '../bids/bids.queries.js';
import { currentWording, readRules, readSources } from '../bids/bid-sources.js';
import type { UnprovenInput } from './find-unproven.js';
import type { SentenceInput } from './write-sentence.js';

export type RuleLimit = { id: string; text: string; limit: Limit };

const operatorWords = { above: 'above', atLeast: 'at least', atMost: 'at most' };

export function toSentenceInput(saved: SavedBid, promise: SavedPromise): SentenceInput {
  const { approval, draft, outline, title } = promise;

  return {
    promise: approval ? title : (outline?.question ?? title),
    approvedSentence: approval?.sentence ?? '',
    rejectedSentence: draft?.sentence ?? null,
    rules: answeredRules(saved, promise).map((rule) => ({
      ...toNamed(rule),
      oldValue: rule.before && writeValue(rule.before),
      quotes: rule.quotes.map(({ text }) => text),
      limits: limitsOf(rule).map(({ id, text }) => ({ id, text })),
      otherWay: rule.otherWay?.text ?? null,
    })),
    failedChecks: findChecks(draft ?? currentWording(promise), saved, ['failed', 'excused']),
    facts: publicFacts(saved).map(toNamed),
  };
}

export function toUnprovenInput(
  wording: Wording,
  saved: SavedBid,
  promise: SavedPromise,
): UnprovenInput {
  const usesOtherWay = findChecks(wording, saved, ['excused']).length > 0;
  const otherWays = answeredRules(saved, promise).flatMap(({ otherWay }) => otherWay?.text ?? []);

  return {
    sentence: fillPlaces(wording.sentence, readSources(saved)),
    facts: publicFacts(saved).map(({ title, value }) => ({ title, value: writeValue(value) })),
    passedChecks: findChecks(wording, saved, ['passed']),
    buyerAccepts: usesOtherWay ? otherWays : [],
  };
}

export function answeredRules(saved: SavedBid, promise: SavedPromise): Rule[] {
  const answered = new Set(sourcesOf(currentWording(promise)));
  return readRules(saved)
    .filter(({ id }) => answered.has(id))
    .toSorted(byId);
}

export function publicFacts({ facts }: SavedBid): Fact[] {
  return facts.filter(({ isPrivate }) => !isPrivate).toSorted(byId);
}

function byId(first: { id: string }, second: { id: string }): number {
  return first.id < second.id ? -1 : 1;
}

export function limitsOf({ id, quotes }: Rule): RuleLimit[] {
  return quotes.flatMap(({ limit, text }, index) =>
    limit ? [{ id: `${id}-${index + 1}`, text, limit }] : [],
  );
}

export function findChecks(
  { checks }: Pick<Wording, 'checks'>,
  saved: SavedBid,
  results: readonly CheckResult[],
): string[] {
  const sources = readSources(saved);
  return checks
    .filter((check) => check.kind === 'comparison')
    .filter((check) => !sourcesOfCheck(check).some((id) => sources.get(id)?.isPrivate))
    .filter((check) => results.includes(runCheck(check, sources, saved.notice.publishedAt)))
    .map((check) => describeCheck(check, sources));
}

function describeCheck({ left, operator, right, times }: Comparison, sources: Sources): string {
  const ours = sources.get(left)?.value;
  const limit = typeof right === 'string' ? sources.get(right)?.value : right;
  const factor = times === 1 ? '' : `${times} x `;
  return `${left} is ${describeValue(ours)}, it must be ${operatorWords[operator]} ${factor}${describeValue(limit)}`;
}

function describeValue(value: Value | undefined): string {
  return value ? writeValue(value) : 'unknown';
}

export function toNamed({ id, title, value }: { id: string; title: string; value: Value }) {
  return { id, title, kind: value.kind, value: writeValue(value) };
}

export function fillPlaces(sentence: string, sources: Sources): string {
  return splitSentence(sentence)
    .map((part) =>
      part.kind === 'text' ? part.text : describeValue(sources.get(part.sourceId)?.value),
    )
    .join('');
}
