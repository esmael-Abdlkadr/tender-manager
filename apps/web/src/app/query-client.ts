import { QueryClient } from '@tanstack/react-query';
import { isTemporary } from '../api/api-error';

const wakeUpRetries = 10;

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: (failures, error) => failures < wakeUpRetries && isTemporary(error),
      staleTime: 30_000,
    },
  },
});
