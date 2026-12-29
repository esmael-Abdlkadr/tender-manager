import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { GivenProof, PlanChoice, ReadyBid, StartChange } from '@tender/contract';
import { send, sendJson } from '../api/request';
import { refreshBid } from '../bid/use-bid';

type Decision = { bidId: string } & (
  { path: 'rescue'; body: PlanChoice } | { path: 'later-start'; body: StartChange }
);

export function useDecide() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ bidId, body, path }: Decision) =>
      sendJson('POST', `bids/${bidId}/${path}`, body),
    onSettled: () => refreshBid(queryClient),
  });
}

export function useAskForProofs() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => send('proof-requests', { method: 'POST' }),
    onSettled: () => refreshBid(queryClient),
  });
}

export function useGiveProofs() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (proofs: readonly GivenProof[]) => sendJson('POST', 'proofs', proofs),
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
