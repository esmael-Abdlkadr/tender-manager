import { parentPort, workerData } from 'node:worker_threads';
import {
  getDocument,
  type PDFDocumentProxy,
  VerbosityLevel,
} from 'pdfjs-dist/legacy/build/pdf.mjs';
import type { PdfPage, PdfText } from './index.js';

const { content, maxCharacters } = workerData as { content: Uint8Array; maxCharacters: number };

const { promise } = getDocument({
  data: new Uint8Array(content),
  useSystemFonts: false,
  verbosity: VerbosityLevel.ERRORS,
});
const document = await promise;
const text: PdfText = { pages: await readPages(document), pageCount: document.numPages };
parentPort?.postMessage(text);

async function readPages(pdf: PDFDocumentProxy): Promise<PdfPage[]> {
  const pages: PdfPage[] = [];
  let characters = 0;
  for (let number = 1; number <= pdf.numPages; number += 1) {
    const pageText = await readPage(pdf, number);
    characters += pageText.length;
    if (characters > maxCharacters && pages.length > 0) {
      break;
    }
    pages.push({ number, text: pageText.slice(0, maxCharacters).toWellFormed() });
  }
  return pages;
}

async function readPage(pdf: PDFDocumentProxy, number: number): Promise<string> {
  const page = await pdf.getPage(number);
  const { items } = await page.getTextContent();
  return items
    .map((item) => ('str' in item ? `${item.str}${item.hasEOL ? '\n' : ''}` : ''))
    .join('')
    .replaceAll('\0', '')
    .trim();
}
