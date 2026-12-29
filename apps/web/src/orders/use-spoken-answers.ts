import { type Morning, type Shift } from '@tender/contract';
import { formatCount } from '@tender/text';
import { useEffect, useEffectEvent, useRef } from 'react';
import { useVoice } from './use-voice';

export function useSpokenAnswers(morning: Morning | undefined) {
  const { isSpeaking, speak, stop } = useVoice();
  const lastAnswer = useRef<string | null>(null);
  const isTalking = useRef(false);
  const shift = morning?.shift ?? null;
  const answer = readAnswer(shift);

  const sayAnswer = useEffectEvent(() => {
    if (isTalking.current && answer !== null && answer !== lastAnswer.current) {
      lastAnswer.current = answer;
      speak(
        [
          shift?.answer ?? 'I could not find the answer. Please tell me again.',
          ...listAsks(morning),
        ].join(' '),
      );
    }
  });

  useEffect(() => {
    sayAnswer();
  }, [answer]);

  return {
    isSpeaking,
    stop,
    talk: (isSpoken: boolean) => {
      stop();
      isTalking.current = isSpoken;
      lastAnswer.current = answer;
    },
  };
}

function readAnswer(shift: Shift | null): string | null {
  return shift?.order && shift.state !== 'working' ? `${shift.id} ${shift.answer ?? ''}` : null;
}

function listAsks(morning: Morning | undefined): string[] {
  const plan = morning?.decisions.find((decision) => decision.kind === 'plan');
  return plan ? [`My plan has ${formatCount(plan.actions.length, 'step')}. Can I do it?`] : [];
}
