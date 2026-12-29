import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { askedProofsSchema, type GivenProof } from '@tender/contract';
import { request, sendJson } from '../api/request';
import { bidKey } from '../bid/use-bid';

export function useAskedProofs(requestId: string) {
  return useQuery({
    queryKey: ['asked-proofs', requestId],
    queryFn: () => request(askedProofsSchema, `proof-requests/${encodeURIComponent(requestId)}`),
  });
}

export function useAnswerProofs(requestId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (proofs: readonly GivenProof[]) =>
      sendJson('POST', `proof-requests/${encodeURIComponent(requestId)}/proofs`, proofs),
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ['asked-proofs', requestId] }),
        queryClient.invalidateQueries({ queryKey: bidKey() }),
      ]),
  });
}
