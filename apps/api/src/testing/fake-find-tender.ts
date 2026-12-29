import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { z } from 'zod';

const recordFile = join(
  import.meta.dirname,
  '../../../../fixtures/notices/ocds-h6vhtk-07cf3e.json',
);

const recordSchema = z.object({
  records: z.tuple([z.object({ releases: z.array(z.looseObject({ tender: z.looseObject({}) })) })]),
});

type ReleaseChange = { id: string; date: string; tender: Record<string, unknown> };

export class FakeFindTender {
  private change: ReleaseChange | null = null;
  private isDown = false;

  publish(change: ReleaseChange): void {
    this.change = change;
  }

  goDown(): void {
    this.isDown = true;
  }

  async readRecord(): Promise<unknown> {
    if (this.isDown) {
      throw new Error('Find a Tender answered with status 503');
    }
    const [{ releases }] = recordSchema.parse(
      JSON.parse(await readFile(recordFile, 'utf8')),
    ).records;
    const last = releases.at(-1);
    const next = this.change && {
      ...this.change,
      tender: { ...last?.tender, ...this.change.tender },
    };
    return { records: [{ releases: next ? [next, ...releases] : releases }] };
  }
}
