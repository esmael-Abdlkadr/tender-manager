import { instant, type Value } from '@tender/engine';

const dayPattern = /^(?:\d{4}-\d{2}-(?<isoDay>\d{2})|(?<day>\d{1,2}) [A-Za-z]+ \d{4})$/;

export function readPlainValue(kind: Value['kind'], written: string): Value | null {
  const words = written.trim();
  switch (kind) {
    case 'text':
      return words ? { kind, text: words } : null;
    case 'instant':
      return readDay(words);
    case 'money':
    case 'number': {
      const digits = words.replaceAll(/[£,\s]|GBP/g, '');
      const amount = Number(digits);
      if (digits === '' || !Number.isFinite(amount)) {
        return null;
      }
      return kind === 'money' ? { kind, pence: Math.round(amount * 100) } : { kind, amount };
    }
  }
}

function readDay(words: string): Value | null {
  const { day, isoDay } = dayPattern.exec(words)?.groups ?? {};
  const time = new Date(`${words} UTC`);
  return time.getUTCDate() === Number(day ?? isoDay) ? instant(time.toISOString()) : null;
}
