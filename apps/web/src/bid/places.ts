import type { SourceId } from '@tender/engine';
import type { BidSources } from './bid-sources';

export function listPlaces(ownIds: readonly SourceId[], sources: BidSources): string {
  const publicFactIds = [...sources.values()]
    .filter((source) => 'isPrivate' in source && !source.isPrivate)
    .map(({ id }) => id);
  return [...new Set([...ownIds, ...publicFactIds])].map((id) => `{${id}}`).join(' ');
}
