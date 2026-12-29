import type { Section } from '@tender/engine';
import { z } from 'zod';

export const messageSectionId = 'message';

const instantSchema = z.iso.datetime({ offset: true });

const awardCriterionSchema = z.object({
  type: z.string(),
  name: z.string(),
  description: z.string(),
  numbers: z.tuple([z.object({ number: z.number(), weight: z.literal('percentageExact') })]),
});

const lotSchema = z.object({
  contractPeriod: z.object({ startDate: instantSchema, endDate: instantSchema }),
  value: z.object({ amount: z.number(), currency: z.string() }),
  awardCriteria: z.object({ criteria: z.array(awardCriterionSchema) }),
  selectionCriteria: z.object({
    criteria: z.array(z.object({ type: z.string(), description: z.string() })),
  }),
});

const tenderSchema = z.object({
  description: z.string(),
  tenderPeriod: z.object({ endDate: instantSchema }),
  contractTerms: z.object({ financialTerms: z.string() }),
  riskDetails: z.string(),
  lots: z.tuple([lotSchema]),
  amendments: z.array(z.object({ description: z.string() })).default([]),
});

const releaseSchema = z
  .object({ id: z.string(), date: instantSchema, tender: z.unknown() })
  .transform(({ id, date, tender }) => ({ id, publishedAt: new Date(date), tender }));

const recordPackageSchema = z.object({
  records: z.tuple([z.object({ releases: z.array(releaseSchema).min(1) })]),
});

export type Release = z.infer<typeof releaseSchema>;

export type Notice = {
  id: string;
  url: string;
  publishedAt: Date;
  closesAt: Date;
  sections: Section[];
};

export function readReleases(recordPackage: unknown): Release[] {
  const [record] = recordPackageSchema.parse(recordPackage).records;
  return record.releases.toSorted(
    (left, right) => left.publishedAt.getTime() - right.publishedAt.getTime(),
  );
}

export function readNotice({ id, publishedAt, tender: data }: Release): Notice {
  const tender = tenderSchema.parse(data);
  return {
    id,
    url: noticeUrl(id),
    publishedAt,
    closesAt: new Date(tender.tenderPeriod.endDate),
    sections: readSections(tender),
  };
}

export function noticeUrl(noticeId: string): string {
  return `https://www.find-tender.service.gov.uk/Notice/${noticeId}`;
}

function readSections(tender: z.infer<typeof tenderSchema>): Section[] {
  const [lot] = tender.lots;
  const sections: Section[] = [
    { id: 'description', title: 'What the buyer needs', text: tender.description },
    { id: 'last-day', title: 'Last day to send', text: tender.tenderPeriod.endDate },
    {
      id: 'contract-period',
      title: 'Contract period',
      text: `${lot.contractPeriod.startDate} to ${lot.contractPeriod.endDate}`,
    },
    {
      id: 'contract-value',
      title: 'Contract value',
      text: `${lot.value.amount} ${lot.value.currency}`,
    },
    { id: 'payment-terms', title: 'Payment terms', text: tender.contractTerms.financialTerms },
    { id: 'risks', title: 'Risks', text: tender.riskDetails },
    ...lot.awardCriteria.criteria.map(({ type, name, description, numbers: [weight] }) => ({
      id: `award-${type}`,
      title: `How the buyer gives marks: ${name}`,
      text: `${name} ${weight.number}%\n${description}`,
    })),
    ...lot.selectionCriteria.criteria.map(({ type, description }) => ({
      id: `selection-${type}`,
      title: `Who can take part: ${type}`,
      text: description,
    })),
    ...tender.amendments.map(({ description }) => ({
      id: messageSectionId,
      title: 'The message from the buyer',
      text: description,
    })),
  ];
  return assertUniqueIds(sections);
}

function assertUniqueIds(sections: Section[]): Section[] {
  if (new Set(sections.map(({ id }) => id)).size < sections.length) {
    throw new Error('Two sections of the notice have the same id');
  }
  return sections;
}
