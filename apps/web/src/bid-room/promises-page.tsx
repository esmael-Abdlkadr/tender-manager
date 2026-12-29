import { PromiseList } from './promise-list';
import { useBidRoom } from './use-bid-room';

export function PromisesPage() {
  const { bid, selectedId } = useBidRoom();

  return <PromiseList promises={bid.promises} selectedId={selectedId} sources={bid} />;
}
