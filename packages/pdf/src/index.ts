import { Worker } from 'node:worker_threads';

export type PdfPage = { number: number; text: string };
export type PdfText = { pages: readonly PdfPage[]; pageCount: number };

const usualMaxCharacters = 120_000;
const timeLimitMs = 20_000;
const memoryLimitMb = 160;

let lastReading: Promise<unknown> = Promise.resolve();

export function readPdf(
  content: Uint8Array,
  maxCharacters = usualMaxCharacters,
): Promise<PdfText | null> {
  const reading = lastReading.then(() => readInWorker(content, maxCharacters));
  lastReading = reading;
  return reading;
}

async function readInWorker(content: Uint8Array, maxCharacters: number): Promise<PdfText | null> {
  const worker = new Worker(new URL('./worker.js', import.meta.url), {
    workerData: { content, maxCharacters },
    resourceLimits: { maxOldGenerationSizeMb: memoryLimitMb },
    stdout: true,
    stderr: true,
  });
  const timer = setTimeout(() => void worker.terminate(), timeLimitMs);
  try {
    return await new Promise((resolve) => {
      worker.once('message', resolve);
      worker.once('error', () => {
        resolve(null);
      });
      worker.once('exit', () => {
        resolve(null);
      });
    });
  } finally {
    clearTimeout(timer);
    await worker.terminate();
  }
}
