import { formatDate } from '@tender/text';

const dayMs = 24 * 3_600_000;

export function isOld(readAt: Date): boolean {
  return readAt.getTime() < Date.now() - dayMs;
}

export function findOldest(times: readonly Date[]): Date {
  return new Date(Math.min(...times.map((time) => time.getTime())));
}

export function describeReadTime(readAt: Date): string[] {
  return isOld(readAt)
    ? [`The public site does not answer now. I read this on ${formatDate(readAt.toISOString())}.`]
    : [];
}
