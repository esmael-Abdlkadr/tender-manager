import { useEffect, useRef, useState } from 'react';

type SpeechResult = { results: ArrayLike<ArrayLike<{ transcript: string }>> };
type SpeechFailure = { error: string };

type Recognition = {
  lang: string;
  interimResults: boolean;
  onresult: ((event: SpeechResult) => void) | null;
  onerror: ((event: SpeechFailure) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};

type SpeechWindow = Window & { webkitSpeechRecognition?: new () => Recognition };

const microphoneErrors = new Set(['not-allowed', 'service-not-allowed', 'audio-capture']);

export function useSpeech(onWords: (words: string) => void) {
  const { webkitSpeechRecognition: SpeechRecognition } = window as SpeechWindow;
  const recognition = useRef<Recognition | null>(null);
  const [isListening, setIsListening] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => () => recognition.current?.abort(), []);

  function start() {
    if (!SpeechRecognition) {
      return;
    }
    const next = new SpeechRecognition();
    next.lang = 'en-US';
    next.interimResults = true;
    next.onresult = ({ results }) => {
      onWords(
        Array.from(results, (result) => result[0]?.transcript ?? '')
          .join('')
          .trim(),
      );
    };
    next.onerror = ({ error }) => {
      setProblem(
        microphoneErrors.has(error)
          ? 'The browser cannot use your microphone. Allow it, or write your order.'
          : 'I did not hear you. Try again, or write your order.',
      );
    };
    next.onend = () => {
      setIsListening(false);
    };
    recognition.current = next;
    setProblem(null);
    setIsListening(true);
    next.start();
  }

  return {
    canListen: SpeechRecognition !== undefined,
    isListening,
    problem,
    toggle: () => {
      if (isListening) {
        recognition.current?.stop();
      } else {
        start();
      }
    },
  };
}
