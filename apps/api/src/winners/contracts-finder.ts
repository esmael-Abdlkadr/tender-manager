import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import { textSchema } from '../tenders/text-schema.js';

const searchUrl = 'https://www.contractsfinder.service.gov.uk/api/rest/2/search_notices/json';
const timeLimitMs = 15_000;
const mostContracts = 100;

const poundsSchema = z
  .number()
  .nullish()
  .transform((pounds) => pounds ?? 0);

const plainTextSchema = textSchema.transform((text) =>
  text.replaceAll('&amp;', '&').replaceAll('&#039;', '’'),
);

const contractSchema = z.object({
  title: plainTextSchema,
  awardedSupplier: plainTextSchema,
  awardedValue: poundsSchema,
  valueLow: poundsSchema,
  valueHigh: poundsSchema,
});

const resultSchema = z.object({ noticeList: z.array(z.object({ item: contractSchema })) });

export type PastContract = z.infer<typeof contractSchema>;

@Injectable()
export class ContractsFinder {
  async findAwarded(keyword: string, since: Date): Promise<PastContract[]> {
    const response = await fetch(searchUrl, {
      method: 'POST',
      signal: AbortSignal.timeout(timeLimitMs),
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        searchCriteria: {
          keyword,
          types: ['Contract'],
          statuses: ['Awarded'],
          publishedFrom: since.toISOString().slice(0, 10),
        },
        size: mostContracts,
      }),
    });
    if (!response.ok) {
      throw new Error(`Contracts Finder answered with status ${response.status}`);
    }
    return resultSchema.parse(await response.json()).noticeList.map(({ item }) => item);
  }
}
