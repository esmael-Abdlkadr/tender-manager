import { skipToken, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { type Goal, type Scout, scoutSchema } from '@tender/contract';
import { request, sendJson } from '../api/request';
import { bidKey, refreshBid } from '../bid/use-bid';
import { useVisit } from '../visitor/use-visit';

export function useScout() {
  const { data: visit, error: visitError } = useVisit();
  const { data: scout, error: scoutError } = useQuery<Scout>({
    queryKey: [...bidKey(visit?.bidId), 'scout'],
    queryFn: visit ? () => request(scoutSchema, 'scout') : skipToken,
  });

  return { scout, error: visitError ?? scoutError };
}

export function useChangeGoal() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (goal: Goal) => sendJson('PUT', 'scout/goal', goal),
    onSettled: () => refreshBid(queryClient),
  });
}
