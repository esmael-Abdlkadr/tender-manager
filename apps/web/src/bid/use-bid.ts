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
  type NoticeChoice,
} from '@tender/contract';
import { request, send, sendJson } from '../api/request';
import { useVisit, visitQuery } from '../visitor/use-visit';
import firstBidFile from './first-bid.json';

export type Approval = Omit<ApprovalRequest, 'approvalVersion'> & { promise: BidPromise };

const firstBid = bidSchema.parse(firstBidFile);
const bidKey = (bidId?: string) => (bidId ? ['bid', bidId] : ['bid']);

export function useBid(): Bid {
  const { data: visit } = useVisit();
  const { data: bid } = useQuery({
    queryKey: bidKey(visit?.bidId),
    queryFn: visit ? () => request(bidSchema, `bids/${visit.bidId}`) : skipToken,
  });
  return bid ?? firstBid;
}

export function useApprove() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ promise, sentence, sourceVersions }: Approval) => {
      const { bidId } = await queryClient.query(visitQuery);
      const { approvalVersion, id } = promise;
      const body: ApprovalRequest = { approvalVersion, sentence, sourceVersions };
      await sendJson('POST', `bids/${bidId}/promises/${id}/approve`, body);
    },
    onSettled: () => refreshBid(queryClient),
  });
}

export function useTakeNotice() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (noticeId: string) => {
      const { bidId } = await queryClient.query(visitQuery);
      const body: NoticeChoice = { noticeId };
      await sendJson('POST', `bids/${bidId}/notice`, body);
    },
    onSettled: () => refreshBid(queryClient),
  });
}

export function useCheckFile() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (check: FileCheck) => {
      const { bidId } = await queryClient.query(visitQuery);
      await sendJson('POST', `bids/${bidId}/file-check`, check);
    },
    onSettled: () => refreshBid(queryClient),
  });
}

export function useReplay() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async () => {
      const { bidId } = await queryClient.query(visitQuery);
      await queryClient.cancelQueries({ queryKey: bidKey() });
      queryClient.setQueryData(bidKey(bidId), { ...firstBid, id: bidId });
      await send(`bids/${bidId}/replay`, { method: 'POST' });
    },
    onSettled: () => refreshBid(queryClient),
  });
}

export async function refreshBid(queryClient: QueryClient): Promise<void> {
  await queryClient.cancelQueries({ queryKey: bidKey() });
  await queryClient.invalidateQueries({ queryKey: bidKey() });
}
