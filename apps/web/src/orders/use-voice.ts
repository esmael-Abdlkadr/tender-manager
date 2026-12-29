import { useEffect, useRef, useState } from 'react';

const bestVoices = ['Google UK English Female', 'Google US English', 'Samantha'];
const sentences = new Intl.Segmenter('en', { granularity: 'sentence' });

export function useVoice() {
  const { speechSynthesis: voice } = window as Partial<Window>;
  const run = useRef(0);
  const [isSpeaking, setIsSpeaking] = useState(false);

  useEffect(() => {
    voice?.getVoices();
    return () => voice?.cancel();
  }, [voice]);

  function stop() {
    run.current += 1;
    voice?.cancel();
    setIsSpeaking(false);
  }

  function speak(text: string) {
    if (!voice) {
      return;
    }
    stop();
    const thisRun = run.current;
    const parts = [...sentences.segment(toSpokenText(text))].map(({ segment }) => segment.trim());
    const finish = () => {
      if (run.current === thisRun) {
        setIsSpeaking(false);
      }
    };
    setIsSpeaking(true);
    for (const [index, part] of parts.entries()) {
      const words = new SpeechSynthesisUtterance(part);
      words.lang = 'en-GB';
      words.voice = findVoice(voice.getVoices());
      words.onerror = finish;
      words.onend = index === parts.length - 1 ? finish : null;
      voice.speak(words);
    }
  }

  return { isSpeaking, speak, stop };
}

function toSpokenText(text: string): string {
  return text.replaceAll(/\bGBP\b/g, 'pounds').replaceAll(/[“”]/g, '');
}

function findVoice(voices: readonly SpeechSynthesisVoice[]): SpeechSynthesisVoice | null {
  return (
    bestVoices.flatMap((best) => voices.find(({ name }) => name === best) ?? [])[0] ??
    voices.find(({ lang }) => lang === 'en-GB') ??
    null
  );
}
