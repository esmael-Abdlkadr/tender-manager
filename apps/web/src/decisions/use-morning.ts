import { skipToken, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { isQuestion, type Morning, morningSchema, type WorkChoice } from '@tender/contract';
import { isBeingSent } from '../activity/use-activity';
import { request, send, sendJson } from '../api/request';
import { bidKey, refreshBid } from '../bid/use-bid';
import { useVisit } from '../visitor/use-visit';

export function useMorning() {
  const { data: visit, error: visitError } = useVisit();
  const { data: morning, error } = useQuery<Morning>({
    queryKey: [...bidKey(visit?.bidId), 'morning'],
    queryFn: visit ? () => request(morningSchema, 'morning') : skipToken,
    refetchInterval: ({ state }) => (state.data ? timeToNextLook(state.data) : false),
  });
  return { morning, error: visitError ?? error };
}

function timeToNextLook({
  decisions,
  isWriting,
  shift,
  watchedContracts,
}: Morning): number | false {
  if (
    shift?.state === 'working' ||
    watchedContracts.some(({ email }) => isBeingSent(email?.state))
  ) {
    return 1000;
  }
  return isWriting || decisions.some(isQuestion) ? 4000 : false;
}

export function useStartShift() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => send('morning/shift', { method: 'POST' }),
    onSettled: () => refreshBid(queryClient),
  });
}

export function useWorkAlone() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (choice: WorkChoice) => sendJson('PUT', 'morning/work', choice),
    onSettled: () => refreshBid(queryClient),
  });
}
