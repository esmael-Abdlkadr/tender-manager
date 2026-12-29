import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { GreetingChoice } from '@tender/contract';
import { sendJson } from '../api/request';
import { refreshBid } from '../bid/use-bid';

export function useGreet() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (choice: GreetingChoice) => sendJson('POST', 'ending-contracts/greetings', choice),
    onSettled: () => refreshBid(queryClient),
  });
}
