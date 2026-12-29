import { Injectable } from '@nestjs/common';
import { z } from 'zod';

const apiUrl = 'https://www.find-tender.service.gov.uk/api/1.0';
const timeLimitMs = 180_000;

const releasePageSchema = z.object({
  releases: z.array(z.unknown()),
  links: z.object({ next: z.url().optional() }).optional(),
});

@Injectable()
export class FindTender {
  readRecord(tenderId: string): Promise<unknown> {
    return this.read(`${apiUrl}/ocdsRecordPackages/${tenderId}`);
  }

  async readReleases(from: Date, until: Date): Promise<unknown[]> {
    const query = new URLSearchParams({
      limit: '100',
      updatedFrom: toApiTime(from),
      updatedTo: toApiTime(until),
    });
    const releases: unknown[] = [];
    let nextUrl: string | undefined = `${apiUrl}/ocdsReleasePackages?${query.toString()}`;
    while (nextUrl) {
      const page = releasePageSchema.parse(await this.read(nextUrl));
      releases.push(...page.releases);
      nextUrl = page.links?.next;
    }
    return releases;
  }

  private async read(url: string): Promise<unknown> {
    const response = await fetch(url, { signal: AbortSignal.timeout(timeLimitMs) });
    if (!response.ok) {
      throw new Error(`Find a Tender answered with status ${response.status}`);
    }
    return response.json();
  }
}

function toApiTime(time: Date): string {
  return time.toISOString().slice(0, 19);
}
