import { strFromU8, unzipSync } from 'fflate';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startTestApp, type TestApp } from '../testing/test-app.js';
import { TestVisitor } from '../testing/test-visitor.js';

describe('the Word file of a bid', () => {
  let testApp: TestApp;
  let visitor: TestVisitor;

  beforeAll(async () => {
    testApp = await startTestApp();
    visitor = await TestVisitor.start(testApp.url);
  });

  afterAll(() => testApp.app.close());

  function download(from = visitor): Promise<Response> {
    return from.request(`bids/${visitor.bidId}/word`);
  }

  it('does not exist before every answer is safe', async () => {
    expect((await download()).status).toBe(409);
  });

  it('has every approved sentence and nothing that is private', async () => {
    const bid = await visitor.readBid();
    for (const promise of bid.promises.filter(({ status }) => status.kind !== 'safe')) {
      await visitor.approve(bid, promise);
    }
    await visitor.checkFile(bid, 'Only the marks.');

    const response = await download();

    expect(response.status).toBe(200);
    expect(response.headers.get('content-disposition')).toBe(
      'attachment; filename="Finance system, The First Federation Trust.docx"',
    );
    const paragraphs = readParagraphs(new Uint8Array(await response.arrayBuffer()));
    expect(paragraphs.slice(0, 5)).toEqual([
      'Finance system',
      'Our answers for The First Federation Trust',
      'Notice 118818-2026, closes 22 January 2027, 12:00',
      'Quality and price, Yearly sales',
      'Our price is 230,000 GBP.',
    ]);
    expect(paragraphs).toHaveLength(3 + 2 * bid.promises.length + 1);
    expect(paragraphs.filter((paragraph) => paragraph === '')).toEqual([]);
    expect(paragraphs.join(' ')).not.toMatch(/210,000|[{}]|Only the marks/);
  });

  it('is gone again when a promise breaks', async () => {
    const value = { kind: 'money', pence: 90_000_000 };
    await visitor.sendJson('PUT', 'facts/yearly-sales', { version: 1, value });

    expect((await download()).status).toBe(409);
  });

  it('belongs to one visitor', async () => {
    expect((await download(await TestVisitor.start(testApp.url))).status).toBe(404);
  });
});

function readParagraphs(file: Uint8Array): string[] {
  const document = unzipSync(file)['word/document.xml'];
  if (!document) {
    throw new Error('This is not a Word file');
  }
  return [...strFromU8(document).matchAll(/<w:p>.*?<\/w:p>/gs)].map(([paragraph]) =>
    [...paragraph.matchAll(/<w:t[^>]*>(.*?)<\/w:t>/gs)].map(([, text = '']) => text).join(''),
  );
}
