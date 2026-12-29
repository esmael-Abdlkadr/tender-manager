import type { Morning } from '@tender/contract';
import { ArrowUp, Mic, Square, VolumeX } from 'lucide-react';
import { type KeyboardEvent, type SubmitEvent, useId, useState } from 'react';
import styles from './order-box.module.css';
import { useSendOrder } from './use-orders';
import { useSpeech } from './use-speech';
import { useSpokenAnswers } from './use-spoken-answers';

const longestOrder = 500;

const examples = [
  'Our team is busy until June. What now?',
  'Find us a website job that starts after May.',
  'Which website contracts end soon?',
  'Who wins GIS jobs, and at what price?',
];

export function OrderBox({ morning }: { morning: Morning | undefined }) {
  const [words, setWords] = useState('');
  const [isSpoken, setIsSpoken] = useState(false);
  const sendOrder = useSendOrder();
  const voice = useSpokenAnswers(morning);
  const speech = useSpeech((spoken) => {
    setIsSpoken(true);
    setWords(spoken.slice(0, longestOrder));
  });
  const fieldId = useId();
  const isWorking = sendOrder.isPending || morning?.shift?.state === 'working';
  const canSend = morning !== undefined && !isWorking && words.trim().length > 2;
  const problem = sendOrder.error?.message ?? speech.problem;

  function send(order: string, isSpokenOrder: boolean) {
    speech.cancel();
    voice.talk(isSpokenOrder);
    sendOrder.mutate(
      { words: order },
      {
        onSuccess: () => {
          setWords('');
          setIsSpoken(false);
        },
      },
    );
  }

  function handleSubmit(event: SubmitEvent) {
    event.preventDefault();
    if (canSend) {
      send(words, isSpoken);
    }
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      event.currentTarget.form?.requestSubmit();
    }
  }

  return (
    <section className={styles.order}>
      <form className={styles.box} data-is-listening={speech.isListening} onSubmit={handleSubmit}>
        <label htmlFor={fieldId}>Tell your agent what you want</label>
        <textarea
          id={fieldId}
          maxLength={longestOrder}
          onChange={({ currentTarget }) => {
            setWords(currentTarget.value);
          }}
          onKeyDown={handleKeyDown}
          placeholder={speech.isListening ? 'I am listening' : 'Write it like to a colleague'}
          rows={1}
          value={words}
        />
        <div className={styles.buttons}>
          {voice.isSpeaking && (
            <button
              aria-label="Stop the voice"
              className={styles.speak}
              onClick={voice.stop}
              type="button"
            >
              <VolumeX aria-hidden size={17} />
            </button>
          )}
          {speech.canListen && (
            <button
              aria-label={speech.isListening ? 'Stop listening' : 'Speak'}
              aria-pressed={speech.isListening}
              className={styles.speak}
              onClick={() => {
                voice.stop();
                speech.toggle();
              }}
              type="button"
            >
              {speech.isListening ? (
                <Square aria-hidden fill="currentColor" size={13} />
              ) : (
                <Mic aria-hidden size={17} />
              )}
            </button>
          )}
          <button aria-label="Send" className={styles.send} disabled={!canSend} type="submit">
            <ArrowUp aria-hidden size={17} strokeWidth={2.25} />
          </button>
        </div>
      </form>
      {problem && (
        <p className={styles.problem} role="alert">
          {problem}
        </p>
      )}
      <ul aria-label="Examples" className={styles.examples}>
        {examples.map((example) => (
          <li key={example}>
            <button
              disabled={isWorking || !morning}
              onClick={() => {
                send(example, false);
              }}
              type="button"
            >
              {example}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
