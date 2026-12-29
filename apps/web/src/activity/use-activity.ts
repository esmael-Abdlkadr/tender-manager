import { skipToken, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { type ActivityEntry, activitySchema } from '@tender/contract';
import { request, send } from '../api/request';
import { bidKey } from '../bid/use-bid';
import { useVisit } from '../visitor/use-visit';

export function useActivity() {
  const { data: visit } = useVisit();

  return useQuery({
    queryKey: [...bidKey(visit?.bidId), 'activity'],
    queryFn: visit ? () => request(activitySchema, `bids/${visit.bidId}/activity`) : skipToken,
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
