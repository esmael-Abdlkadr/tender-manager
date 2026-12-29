import type { BidDate } from '@tender/contract';
import { describe, expect, it } from 'vitest';
import { writeCalendarFile } from './calendar-file.js';

const now = new Date('2026-12-30T09:00:00Z');
const offer: BidDate = {
  id: 'offer-1',
  bidId: '3f0c5f7e-6f0b-4d6f-9d53-0a4c3b1f2e11',
  kind: 'offer',
  tender: 'Finance system',
  at: '2027-01-22T12:00:00Z',
};

const unfold = (file: string) => file.replaceAll('\r\n ', '').split('\r\n');

describe('writeCalendarFile', () => {
  it('writes the time of an offer', () => {
    const lines = unfold(writeCalendarFile([offer], now));

    expect(lines).toContain('UID:offer-1@tender-manager');
    expect(lines).toContain('DTSTART:20270122T120000Z');
    expect(lines).toContain('SUMMARY:Send the offer: Finance system');
  });

  it('writes the start of a contract as a whole day in London', () => {
    const start: BidDate = { ...offer, kind: 'start', at: '2027-04-20T23:00:00Z' };

    expect(unfold(writeCalendarFile([start], now))).toContain('DTSTART;VALUE=DATE:20270421');
  });

  it.each(['\n', '\r\n', '\r'])('keeps a strange title on one line with %j', (newLine) => {
    const tender = `Système, maps; roads \\ rail${newLine}BEGIN:VEVENT ${'é'.repeat(80)}`;
    const file = writeCalendarFile([{ ...offer, tender }], now);

    expect(file.split(/\r\n|\n|\r/).filter((line) => line === 'BEGIN:VEVENT')).toHaveLength(1);
    expect(unfold(file).join()).toContain('Système\\, maps\\; roads \\\\ rail\\nBEGIN:VEVENT');
    const lengths = file.split('\r\n').map((line) => Buffer.byteLength(line));
    expect(Math.max(...lengths)).toBeLessThanOrEqual(75);
  });
});
