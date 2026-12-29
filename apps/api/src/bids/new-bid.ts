import type { Fact, Quote } from '@tender/contract';
import {
  type Check,
  compare,
  type Comparison,
  instant,
  money,
  number,
  type Section,
  sentBefore,
  solveCheck,
  type Source,
  type SourceId,
  type Sources,
  text,
  type Value,
  withCurrentVersions,
  type Wording,
  withoutExtraSpaces,
} from '@tender/engine';
import { toRuleId } from '../guard/rule-id.js';
import type { FoundTenderRow } from '../scout/found-tender.js';
import type { StrictRule } from '../scout/read-rules.js';
import type { NoticeRow, RuleVersionRow, SavedRule } from '../tenders/tenders.queries.js';
import type { SavedPromise } from './bids.queries.js';

type NewRule = Pick<RuleVersionRow, 'ruleId' | 'title' | 'value' | 'quotes' | 'otherWay'>;
type Question = Pick<SavedPromise, 'key' | 'title'> & {
  question: string;
  readySentence?: string;
  answers: readonly SourceId[];
  checks: readonly Check[];
};
type Priority = NewRule & { isPrice: boolean };

export type NewPromise = Pick<SavedPromise, 'key' | 'title' | 'outline'> & {
  ready: Wording | null;
};
export type BidPlan = { rules: RuleVersionRow[]; price: Fact; promises: NewPromise[] };
export type KnownTender = Pick<FoundTenderRow, 'title' | 'hasVat' | 'rules'> & {
  startsAt: Date;
  value: Value;
};

const vatRate = 1.2;
const mostPriorities = 8;
const longestContext = 400;
const longestTitle = 300;
const weightLine = /^(?<name>.*\p{L}{3}.*?)\s+(?<weight>\d+(?:\.\d+)?)%$/u;

export function countParts(sections: readonly Section[]): number {
  const parts = sections.flatMap(({ id }) => /^lot-(.+?)-(?=[a-z])/.exec(id)?.[1] ?? []);
  return Math.max(1, new Set(parts).size);
}

export function planBid(
  found: KnownTender,
  notice: NoticeRow,
  companyFacts: readonly Fact[],
): BidPlan {
  const rules = readNewRules(found, notice).map((rule) => ({
    ...rule,
    version: 1,
    tenderId: notice.tenderId,
    noticeId: notice.id,
  }));
  const questions = listQuestions(found, notice);
  const sources = toSources(rules, companyFacts);
  const price = findPrice(questions, sources);
  const withPrice = new Map(sources).set(price.id, price);

  return {
    rules,
    price,
    promises: questions.map(({ answers, checks, key, question, readySentence, title }) => {
      const wording = withCurrentVersions(
        {
          sentence: readySentence ?? '',
          checks,
          sourceVersions: Object.fromEntries(answers.map((id) => [id, 1])),
        },
        withPrice,
      );
      return {
        key,
        title,
        outline: { question, checks, sourceVersions: wording.sourceVersions },
        ready: readySentence ? wording : null,
      };
    }),
  };
}

function readNewRules(found: KnownTender, { closesAt, sections }: NoticeRow): NewRule[] {
  const priorities = readPriorities(sections);
  return [
    toRule('buyer-needs', 'What the buyer needs', text(shorten(found.title, longestTitle)), [
      shorten(
        sections.find(({ id }) => id === 'description' || id === 'lot-description')?.text ?? '',
        longestContext,
      ),
    ]),
    toRule('contract-start', 'Contract start', instant(found.startsAt.toISOString()), [
      firstLine(sections, 'contract-period')?.split(' to ', 1)[0],
    ]),
    toRule('last-day', 'Last day to send', instant(closesAt.toISOString()), [
      firstLine(sections, 'last-day') ?? firstLine(sections, 'join-day'),
    ]),
    toRule(
      'contract-value',
      found.hasVat ? 'Contract value with VAT' : 'Contract value',
      found.value,
      [firstLine(sections, 'contract-value')].filter((line) => line?.includes('GBP')),
    ),
    ...(found.rules ?? []).map((rule) => readStrictRule(rule, sections)),
    ...priorities.map(({ otherWay, quotes, ruleId, title, value }) => ({
      ruleId,
      title,
      value,
      quotes,
      otherWay,
    })),
  ].map((rule) => ({ ...rule, quotes: rule.quotes.map((quote) => locate(quote, sections)) }));
}

function toRule(
  ruleId: string,
  title: string,
  value: Value,
  lines: readonly (string | undefined)[],
): NewRule {
  const quotes = lines.flatMap((line): Quote[] =>
    line ? [{ sectionId: '', text: line, limit: null }] : [],
  );
  return { ruleId, title, value, quotes, otherWay: null };
}

function readStrictRule(
  { limit, otherWay, quote, title }: StrictRule,
  sections: readonly Section[],
): NewRule {
  return {
    ...toRule(toRuleId(title), title, limit ? toRuleValue(limit) : text(title), [quote]),
    otherWay: otherWay ? { sectionId: findSection(otherWay, sections), text: otherWay } : null,
  };
}

function toRuleValue({ amount, factId, isTimesPrice }: NonNullable<StrictRule['limit']>): Value {
  if (isTimesPrice) {
    return text(`${amount} times our price`);
  }
  return isMoneyFact(factId) ? money(amount) : number(amount);
}

function isMoneyFact(factId: string): boolean {
  return ['yearly-sales', 'cyber-insurance', 'net-assets', 'profit', 'price'].includes(factId);
}

function readPriorities(sections: readonly Section[]): Priority[] {
  const found = sections
    .filter(({ id }) => id === 'award-quality' || id === 'award-price')
    .flatMap(({ id, text: words }) => readWeights(words, id === 'award-price'));
  return found
    .filter((item, index, all) => all.findIndex(({ ruleId }) => ruleId === item.ruleId) === index)
    .slice(0, mostPriorities);
}

function readWeights(words: string, isPrice: boolean): Priority[] {
  const lines = words.split('\n');
  const starts = lines.flatMap((line, index) => {
    const { name, weight } = weightLine.exec(line.trim())?.groups ?? {};
    return name && weight ? [{ index, name: withoutMarks(name), weight }] : [];
  });
  return starts.map(({ index, name, weight }, position) => {
    const context = lines
      .slice(index, starts[position + 1]?.index)
      .join('\n')
      .trim();
    const isRepeated = starts.filter((other) => other.name === name).length > 1;
    const title = isRepeated ? `${name}: ${lines[index + 1]?.trim() ?? weight}` : name;
    return {
      ...toRule(toRuleId(title), title, text(`${weight}% of the marks`), [
        shorten(context, longestContext),
      ]),
      isPrice,
    };
  });
}

function listQuestions(found: KnownTender, { sections }: NoticeRow): Question[] {
  const rules = found.rules ?? [];
  const priorities = readPriorities(sections);
  const priceRules = rules.filter(({ limit }) => limit?.isTimesPrice);
  return [
    {
      key: 'needs',
      title: 'We can do this work',
      question: 'Who does this work, and where did you do work like this before?',
      answers: ['buyer-needs'],
      checks: [],
    },
    {
      key: 'price',
      title: 'Our price is {price}',
      question: 'What is your total price?',
      readySentence: found.hasVat
        ? 'Our total price is {price} without VAT.'
        : 'Our total price is {price}.',
      answers: [
        'contract-value',
        ...priorities.filter(({ isPrice }) => isPrice).map(({ ruleId }) => ruleId),
        ...priceRules.map(({ title }) => toRuleId(title)),
      ],
      checks: [
        compare('contract-value', 'atLeast', 'price', found.hasVat ? vatRate : 1),
        ...priceRules.flatMap(({ limit }) =>
          limit ? [compare(limit.factId, limit.operator, 'price', limit.amount)] : [],
        ),
      ],
    },
    {
      key: 'start',
      title: 'We start on {contract-start}',
      question: 'When can you start?',
      readySentence: 'We can start on {contract-start}.',
      answers: ['contract-start'],
      checks: [compare('contract-start', 'atLeast', 'team-free-from')],
    },
    ...rules
      .filter((rule) => !priceRules.includes(rule))
      .map(({ limit, title }) => {
        const ruleId = toRuleId(title);
        return {
          key: ruleId,
          title,
          question: `Do you meet this rule: ${title}?`,
          answers: [ruleId],
          checks: limit ? [compare(limit.factId, limit.operator, ruleId)] : [],
        };
      }),
    ...priorities
      .filter(({ isPrice }) => !isPrice)
      .map(({ ruleId, title }) => ({
        key: ruleId,
        title,
        question: `What can you show for “${title}”?`,
        answers: [ruleId],
        checks: [],
      })),
    {
      key: 'deadline',
      title: 'We send the bid on time',
      question: 'When will you send your offer?',
      readySentence: 'We send our offer before {last-day}.',
      answers: ['last-day'],
      checks: [sentBefore('last-day')],
    },
  ];
}

function findPrice(questions: readonly Question[], sources: Sources): Fact {
  const unlimited: Source = {
    id: 'price',
    version: 1,
    value: money(Number.MAX_SAFE_INTEGER / 1e6),
  };
  const open = new Map(sources).set('price', unlimited);
  const limits = questions
    .flatMap(({ checks }) => checks)
    .filter((check): check is Comparison => check.kind === 'comparison' && check.right === 'price')
    .flatMap((check) => {
      const highest = solveCheck(check, 'price', open);
      return highest?.kind === 'money' ? [highest.pence] : [];
    });
  if (limits.length === 0) {
    throw new Error('Nothing in this tender limits the price');
  }
  return {
    id: 'price',
    title: 'Our price',
    version: 1,
    value: { kind: 'money', pence: Math.min(...limits) },
    isPrivate: false,
  };
}

function toSources(rules: readonly SavedRule[], facts: readonly Fact[]): Sources {
  const ruleSources = rules.map(({ quotes, ruleId: id, value, version }) => ({
    id,
    version,
    value,
    quotes,
  }));
  return new Map([...facts, ...ruleSources].map((source): [string, Source] => [source.id, source]));
}

function firstLine(sections: readonly Section[], sectionId: string): string | undefined {
  return sections
    .find(({ id }) => id === sectionId)
    ?.text.split('\n')
    .find((line) => line.trim() !== '');
}

function locate(quote: Quote, sections: readonly Section[]): Quote {
  return { ...quote, sectionId: findSection(quote.text, sections) };
}

function findSection(words: string, sections: readonly Section[]): string {
  const wanted = withoutExtraSpaces(words);
  const section = sections.find(({ text: all }) => withoutExtraSpaces(all).includes(wanted));
  return section?.id ?? 'description';
}

function withoutMarks(name: string): string {
  return name.replace(/^[\s•\-–(]+|[\s:)–-]+$/gu, '');
}

function shorten(words: string, longest: number): string {
  if (words.length <= longest) {
    return words;
  }
  const end = Math.max(words.lastIndexOf('\n', longest), words.lastIndexOf('. ', longest) + 1);
  return words.slice(0, end > 0 ? end : words.lastIndexOf(' ', longest)).trim();
}
