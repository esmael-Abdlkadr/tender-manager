import type { Check, Reason, Value } from '@tender/engine';
import { formatDate, formatDateTime, formatMoney } from '../text/format';
import type { BidSources } from './bid-sources';

const operatorWords = { above: 'above', atLeast: 'at least', atMost: 'at most' };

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

export function formatRequirement(check: Check, sources: BidSources): string {
  if (check.kind === 'deadline') {
    return `not after ${formatSourceValue(check.deadline, sources)}`;
  }
  const { operator, right, times } = check;
  const limit = typeof right === 'string' ? formatSourceValue(right, sources) : formatValue(right);
  return `${operatorWords[operator]} ${times === 1 ? '' : `${times} × `}${limit}`;
}

export function formatReason(reason: Reason, sources: BidSources): string {
  switch (reason.kind) {
    case 'checkFailed':
      return `${formatCheckedTitle(reason.check, sources)} must be ${formatRequirement(reason.check, sources)}.`;
    case 'cannotCompare':
      return `We cannot check this: ${formatCheckedTitle(reason.check, sources)}.`;
    case 'sourceMissing':
      return `There is no fact with the name “${reason.sourceId}”.`;
    case 'sourceChanged':
      return `${sources.get(reason.sourceId)?.title ?? reason.sourceId} changed.`;
    case 'numberWithoutSource':
      return `${reason.number} is not in your company facts.`;
    case 'privateSource':
      return `${sources.get(reason.sourceId)?.title ?? reason.sourceId} is private. The buyer must not see it.`;
    case 'notApproved':
      return 'Nobody approved this sentence yet.';
    case 'sourceUnchanged':
      return `${sources.get(reason.sourceId)?.title ?? reason.sourceId} is the same.`;
  }
}

function formatSourceValue(sourceId: string, sources: BidSources): string {
  const source = sources.get(sourceId);
  return source ? formatValue(source.value) : 'a value that we do not know';
}

function formatCheckedTitle(check: Check, sources: BidSources): string {
  const sourceId = check.kind === 'deadline' ? check.deadline : check.left;
  return sources.get(sourceId)?.title ?? sourceId;
}

function hasHour(time: string): boolean {
  return !time.includes('T00:00:00');
}
