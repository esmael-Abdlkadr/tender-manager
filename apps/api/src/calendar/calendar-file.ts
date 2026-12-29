import type { BidDate } from '@tender/contract';
import { formatBidDate } from '@tender/text';
import { isWholeDay, toLondonDay } from './bid-dates.js';

const lineBytes = 73;

export function writeCalendarFile(dates: readonly BidDate[], now: Date): string {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Tender Manager//EN',
    ...dates.flatMap((date) => writeEvent(date, now)),
    'END:VCALENDAR',
  ];
  return `${lines.map(foldLine).join('\r\n')}\r\n`;
}

function writeEvent(date: BidDate, now: Date): string[] {
  const title = escapeText(formatBidDate(date));
  return [
    'BEGIN:VEVENT',
    `UID:${date.id}@tender-manager`,
    `DTSTAMP:${toStamp(now.toISOString())}`,
    isWholeDay(date)
      ? `DTSTART;VALUE=DATE:${toLondonDay(date.at).replaceAll('-', '')}`
      : `DTSTART:${toStamp(date.at)}`,
    `SUMMARY:${title}`,
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${title}`,
    'TRIGGER:-P1D',
    'END:VALARM',
    'END:VEVENT',
  ];
}

function toStamp(instant: string): string {
  return `${new Date(instant).toISOString().slice(0, 19).replaceAll(/[-:]/g, '')}Z`;
}

function escapeText(words: string): string {
  return words.replaceAll(/[\\;,]/g, '\\$&').replaceAll(/\r?\n|\r/g, '\\n');
}

function foldLine(line: string): string {
  const parts = [''];
  for (const letter of line) {
    const longer = `${parts.at(-1)}${letter}`;
    if (Buffer.byteLength(longer) > lineBytes) {
      parts.push(letter);
    } else {
      parts[parts.length - 1] = longer;
    }
  }
  return parts.join('\r\n ');
}
