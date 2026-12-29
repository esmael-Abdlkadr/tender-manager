const writtenNumber = /\b(\d[\d,]*(?:\.\d+)?)\s?(k|m|bn|thousand|million|billion)?\b/gi;

const multipliers = new Map([
  ['k', 1e3],
  ['thousand', 1e3],
  ['m', 1e6],
  ['million', 1e6],
  ['bn', 1e9],
  ['billion', 1e9],
]);

export function numbersIn(text: string): number[] {
  return [...text.matchAll(writtenNumber)].map(([, digits = '', unit = '']) => {
    const amount = Number(digits.replaceAll(',', ''));
    return amount * (multipliers.get(unit.toLowerCase()) ?? 1);
  });
}
