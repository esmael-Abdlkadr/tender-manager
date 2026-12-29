import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  answerReadingSchema,
  askedQuestionSchema,
  type HelperAnswer,
  type OwnWords,
} from '@tender/contract';
import { request, sendJson } from '../api/request';
import { bidKey } from '../bid/use-bid';

export type AnswerQuestion = ReturnType<typeof useAnswerQuestion>;
export type ReadAnswer = ReturnType<typeof useReadAnswer>;

export function useAskedQuestion(questionId: string) {
  return useQuery({
    queryKey: ['asked-question', questionId],
    queryFn: () => request(askedQuestionSchema, `answers/${encodeURIComponent(questionId)}`),
  });
}

export function useReadAnswer(questionId: string) {
  return useMutation({
    mutationFn: (words: OwnWords) =>
      request(answerReadingSchema, `answers/${encodeURIComponent(questionId)}/reading`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(words),
      }),
  });
}

export function isUnderstood({ data }: ReadAnswer): boolean {
  return data !== undefined && data.kind !== 'unclear';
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
