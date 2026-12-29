import type { Bid } from '@tender/contract';
import { useOutletContext } from 'react-router';
import type { BuyerChange } from '../bid/buyer-change';

export type BidRoomView = { bid: Bid; change: BuyerChange; selectedId: string | undefined };

export function useBidRoom(): BidRoomView {
  return useOutletContext<BidRoomView>();
}
