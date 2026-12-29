import { type Check, runCheck, sourcesOfCheck } from './check.js';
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
  const { checks, sentence } = wording;
  return { sentence, checks, sourceVersions: Object.fromEntries(current) };
}

export function reword(wording: Wording, sentence: string, sources: Sources, now: Date): Wording {
  const isSameSentence = sentence === wording.sentence;
  const checks = wording.checks.map((check) =>
    check.kind === 'comparison'
      ? { ...check, isExcused: isSameSentence && runCheck(check, sources, now) === 'excused' }
      : check,
  );
  return withCurrentVersions({ ...wording, sentence, checks }, sources);
}

export function isUpToDate({ sourceVersions }: Wording, sources: Sources): boolean {
  return Object.entries(sourceVersions).every(
    ([sourceId, version]) => sources.get(sourceId)?.version === version,
  );
}
