const dateFormat = new Intl.DateTimeFormat('en-GB', {
  dateStyle: 'long',
  timeZone: 'Europe/London',
});

const units = ['byte', 'kilobyte', 'megabyte'] as const;

export function formatDate(instant: string): string {
  return dateFormat.format(new Date(instant));
}

export function formatFileSize(byteSize: number): string {
  const power = Math.min(Math.floor(Math.log(byteSize) / Math.log(1024)), units.length - 1);
  return new Intl.NumberFormat('en-GB', {
    maximumFractionDigits: 1,
    style: 'unit',
    unit: units[power],
  }).format(byteSize / 1024 ** power);
}
