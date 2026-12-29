import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { uploadListSchema, uploadSchema } from '@tender/contract';
import { request, send } from '../api/request';
import { useVisit } from '../visitor/use-visit';

const uploadsKey = ['uploads'];

export function useUploads() {
  const { isSuccess: hasVisit } = useVisit();

  return useQuery({
    queryKey: uploadsKey,
    queryFn: () => request(uploadListSchema, 'uploads'),
    enabled: hasVisit,
  });
}

export function useAddUpload() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (file: File) => {
      const body = new FormData();
      body.set('file', file);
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
