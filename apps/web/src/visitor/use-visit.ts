import { useQuery } from '@tanstack/react-query';
import { visitorSchema } from '@tender/contract';
import { request } from '../api/request';

export function useVisit() {
  return useQuery({
    queryKey: ['visit'],
    queryFn: () => request(visitorSchema, 'visitors', { method: 'POST' }),
    staleTime: Infinity,
  });
}
