import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { Fact, FactChange } from '@tender/contract';
import { sendJson } from '../api/request';
import { refreshBid } from '../bid/use-bid';
import { visitQuery } from '../visitor/use-visit';

export function useChangeFact({ id, version }: Fact) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (value: Fact['value']) => {
      await queryClient.query(visitQuery);
      const change: FactChange = { version, value };
      await sendJson('PUT', `facts/${id}`, change);
    },
    onSettled: () => refreshBid(queryClient),
  });
}
