import { skipToken, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { type ActivityEntry, activitySchema } from '@tender/contract';
import { request, send } from '../api/request';
import { useBidId } from '../bid/bid-address';
import { bidKey } from '../bid/use-bid';

export function useActivity() {
  const bidId = useBidId();

  return useQuery({
    queryKey: [...bidKey(bidId), 'activity'],
    queryFn: bidId ? () => request(activitySchema, `bids/${bidId}/activity`) : skipToken,
    refetchInterval: ({ state }) => (state.data?.some(isBeingSent) ? 1000 : false),
  });
}

export function useSendEmail() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (emailId: string) => send(`emails/${emailId}/send`, { method: 'POST' }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: bidKey() }),
  });
}

function isBeingSent(entry: ActivityEntry): boolean {
  return entry.kind === 'email' && (entry.state === 'waiting' || entry.state === 'sending');
}
