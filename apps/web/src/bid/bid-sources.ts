import type { Bid, Fact, Rule } from '@tender/contract';
import type { SourceId } from '@tender/engine';

export type BidSources = ReadonlyMap<SourceId, Fact | Rule>;

export function readSources({ facts, rules }: Pick<Bid, 'facts' | 'rules'>): BidSources {
  return new Map([...rules, ...facts].map((source) => [source.id, source]));
}
