import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { HelperAnswer, PlanChoice, Proof, ReadyBid, StartChange } from '@tender/contract';
import { sendJson } from '../api/request';
import { refreshBid } from '../bid/use-bid';

type Decision = { bidId: string } & (
  | { path: 'rescue'; body: PlanChoice }
  | { path: 'later-start'; body: StartChange }
  | { path: `questions/${string}/answer`; body: HelperAnswer }
  | { path: `objections/${string}/proof`; body: Proof }
);

export function useDecide() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ bidId, body, path }: Decision) =>
      sendJson('POST', `bids/${bidId}/${path}`, body),
    onSettled: () => refreshBid(queryClient),
  });
}

export function useApproveBids() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (bids: readonly ReadyBid[]) =>
      Promise.all(
        bids.map(({ approvals, bidId }) => sendJson('POST', `bids/${bidId}/approvals`, approvals)),
      ),
    onSettled: () => refreshBid(queryClient),
  });
}
