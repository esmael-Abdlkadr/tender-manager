import { formatDate } from '@tender/text';

export type Period = { since: string; until: string };

const mostYears = 6;
const yearsPerSearch = 3;

export function toPeriod(since: string | null, until: string | null): Period {
  const lastDay = until ?? readToday();
  const firstDay = addYears(lastDay, -mostYears);
  return { since: since && since > firstDay ? since : firstDay, until: lastDay };
}

export function listPublishedPeriods({ since }: Period): Period[] {
  return splitPeriod({ since, until: readToday() });
}

export function describePeriod({ since, until }: Period): string {
  const year = since.slice(0, 4);
  if (since === `${year}-01-01` && until === `${year}-12-31`) {
    return `in ${year}`;
  }
  return since === addYears(until, -mostYears) && until === readToday()
    ? `in the last ${mostYears} years`
    : `from ${formatDate(since)} to ${formatDate(until)}`;
}

export function addYears(day: string, years: number): string {
  const date = new Date(day);
  date.setUTCFullYear(date.getUTCFullYear() + years);
  return toDay(date);
}

export function addDays(day: string, days: number): string {
  const date = new Date(day);
  date.setUTCDate(date.getUTCDate() + days);
  return toDay(date);
}

export function readLastYear(): Period {
  const year = Number(readToday().slice(0, 4)) - 1;
  return { since: `${year}-01-01`, until: `${year}-12-31` };
}

export function readToday(): string {
  return toDay(new Date());
}

function splitPeriod({ since, until }: Period): Period[] {
  const next = addYears(since, yearsPerSearch);
  return next >= until
    ? [{ since, until }]
    : [{ since, until: addDays(next, -1) }, ...splitPeriod({ since: next, until })];
}

function toDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}
