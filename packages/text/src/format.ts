const dateFormat = new Intl.DateTimeFormat('en-GB', {
  dateStyle: 'long',
  timeZone: 'Europe/London',
});

const dateTimeFormat = new Intl.DateTimeFormat('en-GB', {
  dateStyle: 'long',
  timeStyle: 'short',
  timeZone: 'Europe/London',
});

const dayFormat = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'long',
  timeZone: 'Europe/London',
});

const poundsFormat = new Intl.NumberFormat('en-GB', { maximumFractionDigits: 2 });

const agoFormat = new Intl.RelativeTimeFormat('en-GB', { numeric: 'always' });

const minute = 60_000;
const hour = 60 * minute;
const day = 24 * hour;

const units = ['byte', 'kilobyte', 'megabyte'] as const;

export function formatDate(instant: string): string {
  return dateFormat.format(new Date(instant));
}

export function formatDateTime(instant: string): string {
  return dateTimeFormat.format(new Date(instant)).replace(' at ', ', ');
}

export function formatDay(instant: string): string {
  return dayFormat.format(new Date(instant));
}

export function formatAgo(instant: string, now: Date): string {
  const passed = now.getTime() - Date.parse(instant);
  if (passed < minute) {
    return 'just now';
  }
  if (passed < hour) {
    return agoFormat.format(-Math.floor(passed / minute), 'minute');
  }
  return passed < day
    ? agoFormat.format(-Math.floor(passed / hour), 'hour')
    : agoFormat.format(-Math.floor(passed / day), 'day');
}

export function formatTimeLeft(instant: string, now: Date): string {
  const left = Date.parse(instant) - now.getTime();
  if (left <= 0) {
    return 'closed';
  }
  return left < 2 * day
    ? `${formatCount(Math.floor(left / hour), 'hour')} left`
    : `${formatCount(Math.floor(left / day), 'day')} left`;
}

export function formatCount(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? '' : 's'}`;
}

export function formatMoney(pence: number): string {
  return `${formatAmount(pence)} GBP`;
}

export function formatAmount(pence: number): string {
  return poundsFormat.format(pence / 100);
}

export function formatFileSize(byteSize: number): string {
  const power = Math.min(Math.floor(Math.log(byteSize) / Math.log(1024)), units.length - 1);
  return new Intl.NumberFormat('en-GB', {
    maximumFractionDigits: 1,
    style: 'unit',
    unit: units[power],
  }).format(byteSize / 1024 ** power);
}
