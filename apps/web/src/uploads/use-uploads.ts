import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { type RuleChoice, type Upload, uploadListSchema, uploadSchema } from '@tender/contract';
import { request, send, sendJson } from '../api/request';
import { refreshBid } from '../bid/use-bid';
import { useVisit, visitQuery } from '../visitor/use-visit';

const uploadsKey = ['uploads'];

export function useUploads() {
  const { isSuccess: hasVisit } = useVisit();

  return useQuery({
    queryKey: uploadsKey,
    queryFn: () => request(uploadListSchema, 'uploads'),
    enabled: hasVisit,
    refetchInterval: ({ state }) => (state.data?.some(isBeingRead) ? 1500 : false),
  });
}

function isBeingRead({ reading }: Upload): boolean {
  return reading?.state === 'reading';
}

export function useAddUpload() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (readFile: () => File | Promise<File>) => {
      const body = new FormData();
      body.set('file', await readFile());
      return request(uploadSchema, 'uploads', { method: 'POST', body });
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: uploadsKey }),
  });
}

export function useRemoveUpload() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (uploadId: string) => send(`uploads/${uploadId}`, { method: 'DELETE' }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: uploadsKey }),
  });
}

export function useReadFile() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (uploadId: string) => {
      const { bidId } = await queryClient.query(visitQuery);
      await send(`bids/${bidId}/files/${uploadId}/reading`, { method: 'POST' });
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: uploadsKey }),
  });
}

export function useFileRules() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (choice: RuleChoice) => {
      const { bidId } = await queryClient.query(visitQuery);
      await sendJson('POST', `bids/${bidId}/rules`, choice);
    },
    onSettled: () =>
      Promise.all([
        refreshBid(queryClient),
        queryClient.invalidateQueries({ queryKey: uploadsKey }),
      ]),
  });
}
