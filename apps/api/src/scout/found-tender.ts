import { money, type Section } from '@tender/engine';
import { z } from 'zod';
import type { foundTender } from '../db/schema.js';
import { textSchema } from '../tenders/text-schema.js';

export type FoundTenderRow = typeof foundTender.$inferSelect;
export type NewTender = Omit<FoundTenderRow, 'rules' | 'readTries' | 'isCancelled' | 'announcedAt'>;

export type ScoutNews =
  { kind: 'found'; tender: NewTender } | { kind: 'cancelled'; tenderId: string };

const instantSchema = z.iso.datetime({ offset: true });

const criteriaSchema = z.object({
  criteria: z.array(z.object({ description: textSchema })).default([]),
});

const lotSchema = z.object({
  contractPeriod: z.object({ startDate: instantSchema.optional() }).optional(),
  selectionCriteria: criteriaSchema.optional(),
});

const releaseSchema = z.object({
  ocid: z.string(),
  id: z.string(),
  date: instantSchema,
  buyer: z.object({ name: z.string() }),
  tender: z.object({
    title: z.string(),
    description: textSchema,
    value: z
      .object({
        amount: z.number().optional(),
        amountGross: z.number().optional(),
        currency: z.string(),
      })
      .optional(),
    tenderPeriod: z.object({ endDate: instantSchema.optional() }).optional(),
    expressionOfInterestDeadline: instantSchema.optional(),
    items: z
      .array(
        z.object({ additionalClassifications: z.array(z.object({ id: z.string() })).default([]) }),
      )
      .default([]),
    lots: z.array(lotSchema).default([]),
    amendments: z.array(z.object({ description: textSchema })).default([]),
  }),
});

const tagSchema = z.object({ ocid: z.string(), tag: z.tuple([z.string()], z.string()) });

type Release = z.infer<typeof releaseSchema>;

export function readScoutNews(data: unknown): ScoutNews | null {
  const tagged = tagSchema.safeParse(data);
  const tag = tagged.data?.tag[0];
  if (tagged.data && tag === 'tenderCancellation') {
    return { kind: 'cancelled', tenderId: tagged.data.ocid };
  }
  if (tag !== 'tender' && tag !== 'tenderUpdate') {
    return null;
  }
  const release = releaseSchema.safeParse(data).data;
  const closesAt = release && readClosing(release);
  return release && closesAt && isSoftware(release)
    ? { kind: 'found', tender: toNewTender(release, closesAt) }
    : null;
}

function toNewTender({ ocid, id, date, buyer, tender }: Release, closesAt: Date): NewTender {
  const starts = tender.lots.flatMap(({ contractPeriod }) => contractPeriod?.startDate ?? []);
  return {
    id: ocid,
    noticeId: id,
    title: tender.title,
    buyer: buyer.name,
    description: tender.description,
    publishedAt: new Date(date),
    closesAt,
    startsAt: findEarliest(starts),
    ...readContractValue(tender.value),
    sections: readSections(tender),
  };
}

function isSoftware({ tender }: Release): boolean {
  const codes = tender.items.flatMap((item) => item.additionalClassifications);
  const softwareCodes = codes.filter(({ id }) => /^(48|72)/.test(id));
  return softwareCodes.length > codes.length / 2;
}

function readClosing({ tender }: Release): Date | null {
  return findEarliest(
    [tender.expressionOfInterestDeadline, tender.tenderPeriod?.endDate].flatMap(
      (time) => time ?? [],
    ),
  );
}

function readContractValue(value: Release['tender']['value']): Pick<NewTender, 'value' | 'hasVat'> {
  const amount = value?.amount ?? value?.amountGross;
  return amount && value?.currency === 'GBP'
    ? { value: money(amount), hasVat: value.amount === undefined }
    : { value: null, hasVat: false };
}

function readSections({ amendments, lots }: Release['tender']): Section[] {
  const criteria = lots.flatMap(({ selectionCriteria }) => selectionCriteria?.criteria ?? []);
  const texts = [...criteria, ...amendments].map(({ description }) => description.trim());
  return [...new Set(texts)]
    .filter((text) => text !== '')
    .map((text, index) => ({ id: `part-${index + 1}`, title: `Part ${index + 1}`, text }));
}

function findEarliest(times: readonly string[]): Date | null {
  const [first] = times.map((time) => new Date(time)).toSorted((a, b) => a.getTime() - b.getTime());
  return first ?? null;
}
