import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import { textSchema } from '../tenders/text-schema.js';

const searchUrl = 'https://www.contractsfinder.service.gov.uk/api/rest/2/search_notices/json';
const timeLimitMs = 15_000;
const usualSize = 100;

const poundsSchema = z
  .number()
  .nullish()
  .transform((pounds) => pounds ?? 0);

const plainTextSchema = textSchema.transform((text) =>
  text.replaceAll('&amp;', '&').replaceAll('&#039;', '’'),
);

const dateSchema = z
  .string()
  .nullish()
  .transform((time) => {
    const date = new Date(time ?? '');
    return Number.isNaN(date.getTime()) ? null : date;
  });

const contractSchema = z.object({
  id: z.string().min(1),
  title: plainTextSchema,
  description: plainTextSchema,
  organisationName: plainTextSchema,
  awardedSupplier: plainTextSchema,
  awardedValue: poundsSchema,
  valueLow: poundsSchema,
  valueHigh: poundsSchema,
  end: dateSchema,
});

const resultSchema = z.object({ noticeList: z.array(z.object({ item: contractSchema })) });

export type PastContract = z.infer<typeof contractSchema>;

export type AwardedSearch = {
  keyword: string;
  since: Date;
  maximumPounds?: number;
  size?: number;
};

@Injectable()
export class ContractsFinder {
  async findAwarded({
    keyword,
    maximumPounds,
    since,
    size = usualSize,
  }: AwardedSearch): Promise<PastContract[]> {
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
          valueTo: maximumPounds,
        },
        size,
      }),
    });
    if (!response.ok) {
      throw new Error(`Contracts Finder answered with status ${response.status}`);
    }
    return resultSchema.parse(await response.json()).noticeList.map(({ item }) => item);
  }
}
