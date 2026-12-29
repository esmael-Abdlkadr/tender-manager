import { useQueryClient } from '@tanstack/react-query';
import { useMatch } from 'react-router';
import { useVisit, visitQuery } from '../visitor/use-visit';

const bidPattern = '/bids/:bidId/*';

export function useOtherBidId(): string | undefined {
  return useMatch(bidPattern)?.params.bidId;
}

export function useBidId(): string | undefined {
  const { data: visit } = useVisit();
  const otherBidId = useOtherBidId();
  return visit && (otherBidId ?? visit.bidId);
}

export function useBidPath(): string {
  const otherBidId = useOtherBidId();
  return otherBidId ? `/bids/${otherBidId}` : '/bid';
}

export function useFindBidId(): () => Promise<string> {
  const queryClient = useQueryClient();
  const otherBidId = useOtherBidId();
  return async () => {
    const visit = await queryClient.query(visitQuery);
    return otherBidId ?? visit.bidId;
  };
}
