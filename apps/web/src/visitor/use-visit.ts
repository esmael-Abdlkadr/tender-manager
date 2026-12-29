import { queryOptions, useQuery } from '@tanstack/react-query';
import { visitorSchema } from '@tender/contract';
import { request } from '../api/request';

export const visitQuery = queryOptions({
  queryKey: ['visit'],
  queryFn: () =>
    navigator.locks.request('visit', () => request(visitorSchema, 'visitors', { method: 'POST' })),
  staleTime: 'static',
});

export function useVisit() {
  return useQuery(visitQuery);
}
