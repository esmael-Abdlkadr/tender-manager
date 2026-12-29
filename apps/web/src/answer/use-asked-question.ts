import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { askedQuestionSchema, type HelperAnswer } from '@tender/contract';
import { request, sendJson } from '../api/request';
import { bidKey } from '../bid/use-bid';

export function useAskedQuestion(questionId: string) {
  return useQuery({
    queryKey: ['asked-question', questionId],
    queryFn: () => request(askedQuestionSchema, `answers/${encodeURIComponent(questionId)}`),
  });
}

export function useAnswerQuestion(questionId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (answer: HelperAnswer) =>
      sendJson('POST', `answers/${encodeURIComponent(questionId)}`, answer),
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ['asked-question', questionId] }),
        queryClient.invalidateQueries({ queryKey: bidKey() }),
      ]),
  });
}
