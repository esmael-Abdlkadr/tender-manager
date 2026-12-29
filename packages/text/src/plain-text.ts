import { splitSentence, sourcesOfSentence } from '@tender/engine';
import { formatAmount } from './format.js';
import { formatValue, type TitledSources } from './format-value.js';

const longestTitle = 64;

export function toPlainText(sentence: string, sources: TitledSources): string {
  return splitSentence(sentence)
    .map((part) => (part.kind === 'text' ? part.text : formatPlace(part.sourceId, sources)))
    .join('');
}

export function shortenTitle(title: string): string {
  if (title.length <= longestTitle) {
    return title;
  }
  return `${title.slice(0, title.lastIndexOf(' ', longestTitle - 1)).replace(/[\s,;:–-]+$/, '')}…`;
}

export function formatPlace(sourceId: string, sources: TitledSources): string {
  const source = sources.get(sourceId);
  return source ? formatValue(source.value) : `{${sourceId}}`;
}

export function restorePlaces(text: string, original: string, sources: TitledSources): string {
  return sourcesOfSentence(original)
    .map((sourceId) => ({ sourceId, words: formatPlace(sourceId, sources) }))
    .toSorted((left, right) => right.words.length - left.words.length)
    .reduce(
      (sentence, { sourceId, words }) =>
        sentence.replace(wholeWords([words, ...otherWords(sourceId, sources)]), `{${sourceId}}`),
      text,
    );
}

function otherWords(sourceId: string, sources: TitledSources): string[] {
  const value = sources.get(sourceId)?.value;
  return value?.kind === 'money' ? [`£${formatAmount(value.pence)}`] : [];
}

function wholeWords(spellings: readonly string[]): RegExp {
  const words = spellings.map((spelling) => RegExp.escape(spelling)).join('|');
  return new RegExp(`(?<![\\w{£]|\\d[.,])(?:${words})(?![\\w}]| GBP|[.,]\\d)`);
}
