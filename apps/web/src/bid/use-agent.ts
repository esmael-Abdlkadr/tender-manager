import {
  type UseMutationResult,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { type BidPromise, type Job, type JobFailure, jobSchema } from '@tender/contract';
import { request } from '../api/request';
import { visitQuery } from '../visitor/use-visit';
import { refreshBid } from './use-bid';

export const failureMessages: Record<JobFailure, string> = {
  busy: 'Gemini is busy, or its free calls for today are used up. Try again later.',
  limitReached: 'The agent reached its limit for today. You can still edit the sentence.',
  noAnswer: 'The agent did not find a good sentence. Ask again, or edit this one.',
  notConnected: 'The agent is not connected here. You can still edit the sentence.',
  tooLate: 'Something changed while the agent was writing. Ask again.',
};

export function isOpenJob(job: Job | null): job is Job {
  return job !== null && job.state !== 'done' && job.state !== 'failed';
}

export function useAskAgent(): UseMutationResult<Job, Error, string> {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (promiseId: string) => {
      const { bidId } = await queryClient.query(visitQuery);
      return request(jobSchema, `bids/${bidId}/promises/${promiseId}/draft`, { method: 'POST' });
    },
    onSettled: () => refreshBid(queryClient),
  });
}

export function useJob(promise: BidPromise | undefined): Job | null {
  const queryClient = useQueryClient();
  const known = promise?.job ?? null;

  const { data } = useQuery({
    queryKey: ['job', known?.id],
    queryFn: async () => {
      const job = await request(jobSchema, `jobs/${known?.id ?? ''}`).catch(() => null);
      if (!isOpenJob(job)) {
        await refreshBid(queryClient);
      }
      return job;
    },
    enabled: isOpenJob(known),
    refetchInterval: ({ state }) => (isOpenJob(state.data ?? known) ? 1000 : false),
    staleTime: 0,
  });
  return isOpenJob(known) ? (data ?? known) : known;
}
