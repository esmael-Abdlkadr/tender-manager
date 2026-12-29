import type { Section } from '@tender/engine';
import { z } from 'zod';
import { textSchema } from './text-schema.js';

export const messageSectionId = 'message';
export const questionDaySectionId = 'question-day';

const instantSchema = z.iso.datetime({ offset: true });

const moneySchema = z.object({
  amount: z.number().optional(),
  amountGross: z.number().optional(),
  currency: z.string(),
});

const awardCriterionSchema = z.object({
  type: z.string(),
  name: textSchema,
  description: textSchema,
  numbers: z.array(z.object({ number: z.number() })).default([]),
});

const selectionCriterionSchema = z.object({
  type: z.string().default('other'),
  description: textSchema,
});

const lotSchema = z.object({
  id: z.string(),
  description: textSchema,
  contractPeriod: z
    .object({ startDate: z.string(), endDate: z.string(), durationInDays: z.number() })
    .partial()
    .default({}),
  renewal: z.object({ description: textSchema }).optional(),
  options: z.object({ description: textSchema }).optional(),
  value: moneySchema.optional(),
  awardCriteria: z
    .object({
      description: textSchema,
      weightingDescription: textSchema,
      criteria: z.array(awardCriterionSchema).default([]),
    })
    .optional(),
  selectionCriteria: z
    .object({ criteria: z.array(selectionCriterionSchema).default([]) })
    .optional(),
});

const tenderSchema = z.object({
  description: textSchema,
  procurementMethodDetails: textSchema,
  procedure: z.object({ features: textSchema }).optional(),
  tenderPeriod: z.object({ endDate: instantSchema }).optional(),
  expressionOfInterestDeadline: instantSchema.optional(),
  enquiryPeriod: z.object({ endDate: z.string() }).optional(),
  submissionMethodDetails: textSchema,
  contractTerms: z.object({ financialTerms: textSchema }).optional(),
  riskDetails: textSchema,
  lots: z.array(lotSchema).default([]),
  amendments: z.array(z.object({ description: textSchema })).default([]),
});

type Tender = z.infer<typeof tenderSchema>;
type Lot = z.infer<typeof lotSchema>;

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
  const lastDay = tender.tenderPeriod?.endDate ?? tender.expressionOfInterestDeadline;
  if (!lastDay) {
    throw new Error(`The notice ${id} has no last day`);
  }
  return {
    id,
    url: noticeUrl(id),
    publishedAt,
    closesAt: new Date(lastDay),
    sections: readSections(tender),
  };
}

export function noticeUrl(noticeId: string): string {
  return `https://www.find-tender.service.gov.uk/Notice/${noticeId}`;
}

function readSections(tender: Tender): Section[] {
  const { amendments, contractTerms, enquiryPeriod, lots, tenderPeriod } = tender;
  const sections = [
    { id: 'description', title: 'What the buyer needs', text: tender.description },
    { id: 'last-day', title: 'Last day to send', text: tenderPeriod?.endDate ?? '' },
    {
      id: 'join-day',
      title: 'Last day to ask to take part',
      text: tender.expressionOfInterestDeadline ?? '',
    },
    {
      id: questionDaySectionId,
      title: 'Last day for questions',
      text: enquiryPeriod?.endDate ?? '',
    },
    { id: 'how-to-send', title: 'How to send the bid', text: tender.submissionMethodDetails },
    {
      id: 'procedure',
      title: 'How the buyer chooses',
      text: joinTexts([tender.procurementMethodDetails, tender.procedure?.features]),
    },
    ...lots.flatMap((lot) =>
      lots.length === 1 ? readLotSections(lot) : readLotSections(lot).map(toSectionOf(lot)),
    ),
    { id: 'payment-terms', title: 'Payment terms', text: contractTerms?.financialTerms ?? '' },
    { id: 'risks', title: 'Risks', text: tender.riskDetails },
    {
      id: messageSectionId,
      title: 'The message from the buyer',
      text: joinTexts(amendments.map(({ description }) => description)),
    },
  ];
  return sections.filter(({ text }) => text.trim() !== '');
}

function readLotSections(lot: Lot): Section[] {
  const { awardCriteria, contractPeriod, selectionCriteria, value } = lot;
  const { durationInDays, endDate, startDate } = contractPeriod;
  const awards = Map.groupBy(awardCriteria?.criteria ?? [], ({ type }) => type);
  const selections = Map.groupBy(selectionCriteria?.criteria ?? [], ({ type }) => type);

  return [
    { id: 'lot-description', title: 'What this part is about', text: lot.description },
    {
      id: 'contract-period',
      title: 'Contract period',
      text: durationInDays
        ? `${durationInDays} days`
        : [startDate, endDate].filter(Boolean).join(' to '),
    },
    {
      id: 'contract-extension',
      title: 'Longer contract',
      text: joinTexts([lot.renewal?.description, lot.options?.description]),
    },
    { id: 'contract-value', title: 'Contract value', text: writeMoney(value) },
    {
      id: 'award-method',
      title: 'How the buyer gives marks',
      text: joinTexts([awardCriteria?.description, awardCriteria?.weightingDescription]),
    },
    ...[...awards].map(([type, criteria]) => ({
      id: `award-${type}`,
      title: `How the buyer gives marks: ${nameOf(type, criteria)}`,
      text: joinTexts(
        criteria.map(({ description, name, numbers }) =>
          `${name} ${numbers.map(({ number }) => `${number}%`).join(' ')}\n${description}`.trim(),
        ),
      ),
    })),
    ...[...selections].map(([type, criteria]) => ({
      id: `selection-${type}`,
      title: `Who can take part: ${type}`,
      text: joinTexts(criteria.map(({ description }) => description)),
    })),
  ];
}

function nameOf(type: string, criteria: readonly { name: string }[]): string {
  const [first, ...others] = criteria;
  return first?.name && others.length === 0 ? first.name : type;
}

function toSectionOf({ id: lotId }: Lot): (section: Section) => Section {
  return ({ id, text, title }) => ({
    id: `lot-${lotId}-${id}`,
    title: `Lot ${lotId}: ${title}`,
    text,
  });
}

function writeMoney(value: z.infer<typeof moneySchema> | undefined): string {
  if (!value) {
    return '';
  }
  const { amount, amountGross, currency } = value;
  return amount === undefined
    ? `${amountGross ?? 'Unknown'} ${currency} with VAT`
    : `${amount} ${currency}`;
}

function joinTexts(texts: readonly (string | undefined)[]): string {
  return texts.filter(Boolean).join('\n\n');
}
