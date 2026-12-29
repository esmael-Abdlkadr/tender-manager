import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { Order, PlanAnswer } from '@tender/contract';
import { sendJson } from '../api/request';
import { refreshBid } from '../bid/use-bid';

export function useSendOrder() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (order: Order) => sendJson('POST', 'morning/order', order),
    onSettled: () => refreshBid(queryClient),
  });
}

export function useAnswerPlan(shiftId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (answer: PlanAnswer) => sendJson('POST', `morning/plans/${shiftId}`, answer),
    onSettled: () => refreshBid(queryClient),
  });
}
