import { compareSections } from '@tender/engine';
import { askModels } from '../ai/ai-task.js';
import type { LanguageModel } from '../ai/language-model.js';
import { readChange } from '../guard/read-change.js';
import { readBasicRules } from './basic-rules.js';
import type { Finding, MarkedChange } from './marked-change.js';
import { findChanges } from './simple-way.js';

export const ways = ['agent', 'simple'] as const;

export type Way = (typeof ways)[number];

export async function askWay(
  way: Way,
  models: readonly LanguageModel[],
  { after, before }: MarkedChange,
): Promise<Finding[] | null> {
  const canCall = () => Promise.resolve(true);
  if (way === 'simple') {
    const reply = await askModels(models, findChanges, { before, after }, canCall);
    return reply.kind === 'answered'
      ? reply.answer.changes.map(({ quote, title }) => ({ title, quotes: [quote] }))
      : null;
  }
  const input = {
    knownRules: readBasicRules(before),
    changedSections: compareSections(before, after),
  };
  const reply = await askModels(models, readChange, input, canCall);
  return reply.kind === 'answered'
    ? reply.answer.rules.map(({ quotes, title }) => ({
        title,
        quotes: quotes.map(({ text }) => text),
      }))
    : null;
}
