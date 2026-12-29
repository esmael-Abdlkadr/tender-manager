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
  readonly windows: { from: Date; until: Date }[] = [];
  private change: ReleaseChange | null = null;
  private releases: unknown[] = [];
  private readonly records = new Map<string, unknown[]>();
  private isDown = false;

  publish(change: ReleaseChange): void {
    this.change = change;
  }

  publishReleases(...releases: unknown[]): void {
    this.releases = releases;
  }

  publishRecord(tenderId: string, ...releases: unknown[]): void {
    this.records.set(tenderId, releases);
  }

  goDown(): void {
    this.isDown = true;
  }

  async readReleases(from: Date, until: Date): Promise<unknown[]> {
    this.assertUp();
    this.windows.push({ from, until });
    return Promise.resolve(this.releases);
  }

  async readRecord(tenderId: string): Promise<unknown> {
    this.assertUp();
    const published = this.records.get(tenderId);
    if (published) {
      return { records: [{ releases: published }] };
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

  private assertUp(): void {
    if (this.isDown) {
      throw new Error('Find a Tender answered with status 503');
    }
  }
}
