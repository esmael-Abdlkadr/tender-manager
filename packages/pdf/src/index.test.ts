import { readFile } from 'node:fs/promises';
import { readPdf } from '@tender/pdf';
import { describe, expect, it } from 'vitest';

const example = await readFile(
  new URL('../../../apps/web/public/example-buyer-file.pdf', import.meta.url),
);

describe('readPdf', () => {
  it('reads the text of every page', async () => {
    const file = await readPdf(example);

    expect(file?.pageCount).toBe(3);
    expect(file?.pages.map(({ number }) => number)).toEqual([1, 2, 3]);
    expect(file?.pages[1]?.text).toContain('cyber insurance of at least £2,000,000');
  });

  it('stops before a page that is too much', async () => {
    const file = await readPdf(example, 1100);

    expect(file?.pageCount).toBe(3);
    expect(file?.pages.map(({ number }) => number)).toEqual([1, 2]);
  });

  it('cuts a first page that is too long', async () => {
    const file = await readPdf(example, 100);

    expect(file?.pages.map(({ text }) => text.length)).toEqual([100]);
  });

  it('reads many files at the same time', async () => {
    const files = await Promise.all(Array.from({ length: 4 }, () => readPdf(example)));

    expect(files.map((file) => file?.pages.length)).toEqual([3, 3, 3, 3]);
  });

  it('gives nothing for a broken file and reads the next one', async () => {
    const [broken, next] = await Promise.all([readPdf(Buffer.from('%PDF-1.7')), readPdf(example)]);

    expect(broken).toBeNull();
    expect(next?.pageCount).toBe(3);
  });
});
