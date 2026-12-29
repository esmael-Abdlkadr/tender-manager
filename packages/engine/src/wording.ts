import { type Check, sourcesOfCheck } from './check.js';
import { sourcesOfSentence } from './sentence.js';
import type { SourceId, Sources } from './sources.js';

export type SourceVersions = Readonly<Record<SourceId, number>>;

export type Wording = {
  sentence: string;
  checks: readonly Check[];
  sourceVersions: SourceVersions;
};

export function sourcesOf({ sentence, checks, sourceVersions }: Wording): SourceId[] {
  return [
    ...new Set([
      ...Object.keys(sourceVersions),
      ...sourcesOfSentence(sentence),
      ...checks.flatMap(sourcesOfCheck),
    ]),
  ];
}

export function withCurrentVersions(wording: Wording, sources: Sources): Wording {
  const current = sourcesOf(wording).flatMap((sourceId): [SourceId, number][] => {
    const source = sources.get(sourceId);
    return source ? [[sourceId, source.version]] : [];
  });
  return { ...wording, sourceVersions: Object.fromEntries(current) };
}
