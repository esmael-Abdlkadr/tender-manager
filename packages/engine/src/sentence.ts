import type { SourceId } from './sources.js';

export type SentencePart = { kind: 'text'; text: string } | { kind: 'source'; sourceId: SourceId };

const place = /\{([^{}]*)\}/;
const typedNumber = /\p{N}+(?:[.,:/]\p{N}+)*|\b(?:hundred|thousand|million|billion)s?\b/giu;

export function splitSentence(sentence: string): SentencePart[] {
  return sentence
    .split(place)
    .map((part, index): SentencePart =>
      index % 2 === 0 ? { kind: 'text', text: part } : { kind: 'source', sourceId: part },
    )
    .filter((part) => part.kind === 'source' || part.text !== '');
}

export function sourcesOfSentence(sentence: string): SourceId[] {
  return splitSentence(sentence).flatMap((part) => (part.kind === 'source' ? [part.sourceId] : []));
}

export function typedNumbers(sentence: string): string[] {
  return splitSentence(sentence).flatMap((part) =>
    part.kind === 'text' ? (part.text.match(typedNumber) ?? []) : [],
  );
}
