import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import { textSchema } from '../tenders/text-schema.js';

const searchUrl = 'https://www.contractsfinder.service.gov.uk/api/rest/2/search_notices/json';
const contractsPerSearch = 300;
const timeLimitMs = 60_000;
const longestDescription = 700;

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

const daySchema = z
  .string()
  .nullish()
  .transform((time) => (time ?? '').slice(0, 10));

export const contractSchema = z.object({
  id: z.string().min(1),
  title: plainTextSchema,
  description: plainTextSchema.transform((text) => text.slice(0, longestDescription)),
  organisationName: plainTextSchema,
  awardedSupplier: plainTextSchema,
  awardedValue: poundsSchema,
  awardedDate: daySchema,
  valueLow: poundsSchema,
  valueHigh: poundsSchema,
  end: dateSchema,
});

const resultSchema = z.object({
  hitCount: z.number(),
  noticeList: z.array(z.object({ item: contractSchema })),
});

export type PastContract = z.infer<typeof contractSchema>;
export type AwardedContracts = { contracts: PastContract[]; total: number };

export type AwardedSearch = {
  keyword: string;
  since: string;
  until?: string;
  maximumPounds?: number;
};

@Injectable()
export class ContractsFinder {
  async findAwarded({
    keyword,
    maximumPounds,
    since,
    until,
  }: AwardedSearch): Promise<AwardedContracts> {
    const response = await fetch(searchUrl, {
      method: 'POST',
      signal: AbortSignal.timeout(timeLimitMs),
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        searchCriteria: {
          keyword,
          types: ['Contract'],
          statuses: ['Awarded'],
          publishedFrom: since,
          publishedTo: until,
          valueTo: maximumPounds,
        },
        size: contractsPerSearch,
      }),
    });
    if (!response.ok) {
      throw new Error(`Contracts Finder answered with status ${response.status}`);
    }
    const { hitCount, noticeList } = resultSchema.parse(await response.json());
    return { contracts: noticeList.map(({ item }) => item), total: hitCount };
  }
}
