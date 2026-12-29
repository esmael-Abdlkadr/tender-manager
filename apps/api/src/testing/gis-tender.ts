import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { z } from 'zod';

const recordFile = join(
  import.meta.dirname,
  '../../../../fixtures/notices/ocds-h6vhtk-07d76b.json',
);

const releaseSchema = z.looseObject({ id: z.string(), tender: z.looseObject({}) });
const recordSchema = z.object({
  records: z.tuple([z.object({ releases: z.array(releaseSchema) })]),
});

export const gisTenderId = 'ocds-h6vhtk-07d76b';
const noticeId = '121251-2026';

export async function readGisRelease(endDate: string): Promise<z.infer<typeof releaseSchema>> {
  const [{ releases }] = recordSchema.parse(JSON.parse(await readFile(recordFile, 'utf8'))).records;
  const release = releases.find(({ id }) => id === noticeId);
  if (!release) {
    throw new Error(`The notice ${noticeId} is not in the record`);
  }
  return { ...release, tender: { ...release.tender, tenderPeriod: { endDate } } };
}
