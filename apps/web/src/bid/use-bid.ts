import {
  type QueryClient,
  skipToken,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import {
  type ApprovalRequest,
  type Bid,
  type BidPromise,
  bidSchema,
  type FileCheck,
  type FirstAnswer,
  type NoticeChoice,
  type QuestionToBuyer,
} from '@tender/contract';
import { request, send, sendJson } from '../api/request';
import { useVisit } from '../visitor/use-visit';
import { useBidId, useFindBidId } from './bid-address';
import firstBidFile from './first-bid.json';
import { isOpenJob } from './open-job';

export type Approval = Pick<ApprovalRequest, 'round' | 'sentence' | 'sourceVersions'> & {
  promise: BidPromise;
};

const firstBid = bidSchema.parse(firstBidFile);
export const bidKey = (bidId?: string) => (bidId ? ['bid', bidId] : ['bid']);

function useBidQuery() {
  const bidId = useBidId();
  return useQuery({
    queryKey: bidKey(bidId),
    queryFn: bidId ? () => request(bidSchema, `bids/${bidId}`) : skipToken,
    refetchInterval: ({ state }) => (isOpenJob(state.data?.firstDraft ?? null) ? 1500 : false),
  });
}

export function useBid(): Bid {
  return useBidQuery().data ?? firstBid;
}

export function useOtherBid(): { bid: Bid | null; error: Error | null } {
  const { data, error } = useBidQuery();
  return { bid: data ?? null, error };
}

export function useServerStatus(): 'pending' | 'error' | 'success' {
  const visit = useVisit();
  const bid = useBidQuery();
  if (visit.isError || bid.isError) {
    return 'error';
  }
  return bid.isSuccess ? 'success' : 'pending';
}

export function useApprove() {
  const queryClient = useQueryClient();
  const findBidId = useFindBidId();

  return useMutation({
    mutationFn: async ({ promise, ...seen }: Approval) => {
      const bidId = await findBidId();
      const { approvalVersion, draft, id } = promise;
      const body: ApprovalRequest = {
        ...seen,
        approvalVersion,
        draftAnsweredAt: draft?.answeredAt ?? null,
      };
      await sendJson('POST', `bids/${bidId}/promises/${id}/approve`, body);
    },
    onSettled: () => refreshBid(queryClient),
  });
}

export function useWriteFirstDraft() {
  const queryClient = useQueryClient();
  const findBidId = useFindBidId();

  return useMutation({
    mutationFn: async () => {
      const bidId = await findBidId();
      await send(`bids/${bidId}/first-draft`, { method: 'POST' });
    },
    onSettled: () => refreshBid(queryClient),
  });
}

export function useTakeNotice() {
  const queryClient = useQueryClient();
  const findBidId = useFindBidId();

  return useMutation({
    mutationFn: async (noticeId: string) => {
      const bidId = await findBidId();
      const body: NoticeChoice = { noticeId };
      await sendJson('POST', `bids/${bidId}/notice`, body);
    },
    onSettled: () => refreshBid(queryClient),
  });
}

export function useCheckFile() {
  const queryClient = useQueryClient();
  const findBidId = useFindBidId();

  return useMutation({
    mutationFn: async (check: FileCheck) => {
      const bidId = await findBidId();
      await sendJson('POST', `bids/${bidId}/file-check`, check);
    },
    onSettled: () => refreshBid(queryClient),
  });
}

export function useAskBuyer() {
  const queryClient = useQueryClient();
  const findBidId = useFindBidId();

  return useMutation({
    mutationFn: async (question: QuestionToBuyer) => {
      const bidId = await findBidId();
      await sendJson('POST', `bids/${bidId}/question`, question);
    },
    onSettled: () => refreshBid(queryClient),
  });
}

export function useAnswerRule() {
  const queryClient = useQueryClient();
  const findBidId = useFindBidId();

  return useMutation({
    mutationFn: async ({ ruleId, ...answer }: FirstAnswer & { ruleId: string }) => {
      const bidId = await findBidId();
      await sendJson('POST', `bids/${bidId}/rules/${ruleId}/answer`, answer);
    },
    onSettled: () => refreshBid(queryClient),
  });
}

export function useReplay() {
  const queryClient = useQueryClient();
  const findBidId = useFindBidId();

  return useMutation({
    mutationFn: async () => {
      const bidId = await findBidId();
      await queryClient.cancelQueries({ queryKey: bidKey() });
      queryClient.setQueryData<Bid>(bidKey(bidId), (bid = firstBid) => ({
        ...firstBid,
        id: bidId,
        round: bid.round + 1,
      }));
      await send(`bids/${bidId}/replay`, { method: 'POST' });
    },
    onSettled: () => refreshBid(queryClient),
  });
}

export function useStopBid() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (bidId: string) => send(`bids/${bidId}/stop`, { method: 'POST' }),
    onSettled: () => refreshBid(queryClient),
  });
}

export async function refreshBid(queryClient: QueryClient): Promise<void> {
  await queryClient.cancelQueries({ queryKey: bidKey() });
  await queryClient.invalidateQueries({ queryKey: bidKey() });
}
