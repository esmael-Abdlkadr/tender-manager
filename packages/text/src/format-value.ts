import type { Check, Reason, Source, SourceId, Value } from '@tender/engine';
import { formatDate, formatDateTime, formatMoney } from './format.js';

export type TitledSource = Source & { title: string };
export type TitledSources = ReadonlyMap<SourceId, TitledSource>;

const amountWords = { above: 'above', atLeast: 'at least', atMost: 'at most' };
const dateWords = { above: 'after', atLeast: 'on or after', atMost: 'on or before' };

export function formatValue(value: Value): string {
  switch (value.kind) {
    case 'money':
      return formatMoney(value.pence);
    case 'instant':
      return hasHour(value.time) ? formatDateTime(value.time) : formatDate(value.time);
    case 'number':
      return value.amount.toString();
    case 'text':
      return value.text;
  }
}

export function formatRequirement(check: Check, sources: TitledSources): string {
  if (check.kind === 'deadline') {
    return `not after ${formatLimit(sources.get(check.deadline)?.value)}`;
  }
  const { operator, right, times } = check;
  const limit = typeof right === 'string' ? sources.get(right)?.value : right;
  const words = limit?.kind === 'instant' ? dateWords : amountWords;
  return `${words[operator]} ${times === 1 ? '' : `${times} × `}${formatLimit(limit)}`;
}

export function formatReason(reason: Reason, sources: TitledSources): string {
  switch (reason.kind) {
    case 'checkFailed':
      return `${formatCheckedTitle(reason.check, sources)} must be ${formatRequirement(reason.check, sources)}.`;
    case 'cannotCompare':
      return `We cannot check this: ${formatCheckedTitle(reason.check, sources)}.`;
    case 'sourceMissing':
      return `There is no fact with the name “${reason.sourceId}”.`;
    case 'sourceChanged':
      return `${sources.get(reason.sourceId)?.title ?? reason.sourceId} changed.`;
    case 'limitNotChecked':
      return `${sources.get(reason.sourceId)?.title ?? reason.sourceId} has limits that nobody checked yet. Ask the agent to write a new sentence.`;
    case 'numberWithoutSource':
      return `“${reason.number}” is typed by hand, so no company fact stands behind it.`;
    case 'privateSource':
      return `${sources.get(reason.sourceId)?.title ?? reason.sourceId} is private. The buyer must not see it.`;
    case 'notApproved':
      return 'Nobody approved this sentence yet.';
    case 'sourceUnchanged':
      return `${sources.get(reason.sourceId)?.title ?? reason.sourceId} is the same.`;
  }
}

function formatLimit(limit: Value | undefined): string {
  return limit ? formatValue(limit) : 'a value that we do not know';
}

function formatCheckedTitle(check: Check, sources: TitledSources): string {
  const sourceId = check.kind === 'deadline' ? check.deadline : check.left;
  return sources.get(sourceId)?.title ?? sourceId;
}

function hasHour(time: string): boolean {
  return !time.includes('T00:00:00') && !formatDateTime(time).endsWith('00:00');
}
