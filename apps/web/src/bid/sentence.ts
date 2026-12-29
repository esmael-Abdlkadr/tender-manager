import { splitSentence, sourcesOfSentence } from '@tender/engine';
import type { BidSources } from './bid-sources';
import { formatValue } from './format-value';

export function toPlainText(sentence: string, sources: BidSources): string {
  return splitSentence(sentence)
    .map((part) => (part.kind === 'text' ? part.text : formatPlace(part.sourceId, sources)))
    .join('');
}

export function formatPlace(sourceId: string, sources: BidSources): string {
  const source = sources.get(sourceId);
  return source ? formatValue(source.value) : `{${sourceId}}`;
}

export function restorePlaces(text: string, original: string, sources: BidSources): string {
  return sourcesOfSentence(original)
    .map((sourceId) => ({ sourceId, words: formatPlace(sourceId, sources) }))
    .toSorted((left, right) => right.words.length - left.words.length)
    .reduce(
      (sentence, { sourceId, words }) => sentence.replace(wholeWords(words), `{${sourceId}}`),
      text,
    );
}

function wholeWords(words: string): RegExp {
  return new RegExp(`(?<![\\w{]|\\d[.,])${RegExp.escape(words)}(?![\\w}]|[.,]\\d)`);
}
