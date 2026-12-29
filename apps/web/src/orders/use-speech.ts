import { useEffect, useRef, useState } from 'react';

type SpeechResult = { results: ArrayLike<ArrayLike<{ transcript: string }>> };
type SpeechFailure = { error: string };

type Recognition = {
  continuous: boolean;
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

const silenceMs = 2_500;
const nothingHeard = 'I did not hear you. Try again, or write your order.';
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
    let heard = '';
    let silence: number | undefined;
    next.continuous = true;
    next.lang = 'en-US';
    next.interimResults = true;
    next.onresult = ({ results }) => {
      heard = Array.from(results, (result) => result[0]?.transcript ?? '')
        .join('')
        .trim();
      onWords(heard);
      window.clearTimeout(silence);
      silence = window.setTimeout(() => {
        next.stop();
      }, silenceMs);
    };
    next.onerror = ({ error }) => {
      setProblem(
        microphoneErrors.has(error)
          ? 'The browser cannot use your microphone. Allow it, or write your order.'
          : nothingHeard,
      );
    };
    next.onend = () => {
      window.clearTimeout(silence);
      setIsListening(false);
      if (!heard) {
        setProblem((problem) => problem ?? nothingHeard);
      }
    };
    recognition.current = next;
    setProblem(null);
    setIsListening(true);
    next.start();
  }

  function cancel() {
    const current = recognition.current;
    if (current) {
      current.onresult = null;
      current.onerror = null;
      current.onend = null;
      current.abort();
    }
    setProblem(null);
    setIsListening(false);
  }

  return {
    cancel,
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
