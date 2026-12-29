import type { Bid, BidPromise } from '@tender/contract';
import {
  type Check,
  instant,
  money,
  number,
  promiseStatus,
  type Reason,
  runCheck,
  type SourceId,
  sourcesOf,
  sourcesOfCheck,
  type Value,
  withCurrentVersions,
  type Wording,
} from '@tender/engine';
import { formatDateTime, formatValue, toPlainText } from '@tender/text';
import { type BidSources, readSources } from '../bid/bid-sources';
import type { AnswerStatus } from '../bid/first-draft';

export type Moves = Readonly<Record<SliderId, number>>;

export type TriedSlider = {
  id: SliderId;
  title: string;
  start: number;
  amount: number;
  min: number;
  max: number;
  step: number;
  working: { from: number; to: number } | null;
  isWorking: boolean;
  describe: (amount: number) => string;
};

export type TriedPromise = {
  id: string;
  title: string;
  kind: AnswerStatus;
  reasons: readonly Reason[];
  otherWay: string | null;
};

export type TriedBid = {
  sources: BidSources;
  sliders: TriedSlider[];
  promises: TriedPromise[];
};

type SliderId = SourceId;
type Trial = { sources: BidSources; sendsAt: Date };
type Slider = Omit<TriedSlider, 'amount' | 'working' | 'isWorking'>;

const hour = 3_600_000;
const day = 24 * hour;
const sendTime = 'send-time';

const factRanges = [
  { id: 'price', from: 150_000, to: 300_000, step: 1000 },
  { id: 'yearly-sales', from: 500_000, to: 2_000_000, step: 5000 },
  { id: 'cyber-insurance', from: 0, to: 3_000_000, step: 10_000 },
  { id: 'credit-score', from: 0, to: 100, step: 1 },
  { id: 'team-free-from', from: Date.UTC(2027, 0, 1), to: Date.UTC(2027, 5, 1), step: day },
];

export function tryBid(bid: Bid, moves: Moves): TriedBid {
  const saved = readSources(bid);
  const closesAt = Date.parse(bid.notice.closesAt);
  const wordings = bid.promises.map((promise) => ({
    promise,
    wording: withCurrentVersions(promise.draft ?? promise.wording, saved),
  }));
  const checks = wordings.flatMap(({ wording }) => wording.checks);

  const start: Trial = { sources: saved, sendsAt: new Date(closesAt - day) };
  const trial = Object.entries(moves).reduce(
    (current, [id, amount]) => withMove(current, id, amount),
    start,
  );

  return {
    sources: trial.sources,
    sliders: [...readFactSliders(saved), readTimeSlider(closesAt)].map((slider) =>
      trySlider(slider, moves[slider.id] ?? slider.start, checks, trial),
    ),
    promises: wordings.map(({ promise, wording }) => tryPromise(promise, wording, trial, bid)),
  };
}

function readFactSliders(sources: BidSources): Slider[] {
  return factRanges.flatMap(({ id, from, to, step }) => {
    const fact = sources.get(id);
    if (!fact) {
      return [];
    }
    const start = toAmount(fact.value);
    return [
      {
        id,
        title: fact.title,
        start,
        step,
        min: start - step * Math.max(0, Math.floor((start - from) / step)),
        max: start + step * Math.max(0, Math.floor((to - start) / step)),
        describe: (amount) => formatValue(toValue(fact.value.kind, amount)),
      },
    ];
  });
}

function readTimeSlider(closesAt: number): Slider {
  return {
    id: sendTime,
    title: 'We send the bid on',
    start: closesAt - day,
    min: closesAt - 3 * day,
    max: closesAt + day,
    step: hour,
    describe: (amount) => formatDateTime(new Date(amount).toISOString()),
  };
}

function trySlider(
  slider: Slider,
  amount: number,
  allChecks: readonly Check[],
  trial: Trial,
): TriedSlider {
  const { id, max, min, step } = slider;
  const checks = allChecks.filter((check) =>
    id === sendTime ? check.kind === 'deadline' : sourcesOfCheck(check).includes(id),
  );
  const worksAt = (tried: number) => {
    const { sendsAt, sources } = withMove(trial, id, tried);
    return checks.every((check) =>
      ['passed', 'excused'].includes(runCheck(check, sources, sendsAt)),
    );
  };

  const steps = Array.from(
    { length: Math.round((max - min) / step) + 1 },
    (_, index) => min + index * step,
  );
  const from = steps.find(worksAt);
  const to = steps.findLast(worksAt);
  const working = from === undefined || to === undefined ? null : { from, to };

  return { ...slider, amount, working, isWorking: worksAt(amount) };
}

function withMove(trial: Trial, id: SliderId, amount: number): Trial {
  if (id === sendTime) {
    return { ...trial, sendsAt: new Date(amount) };
  }
  const source = trial.sources.get(id);
  if (!source || toAmount(source.value) === amount) {
    return trial;
  }
  const value = toValue(source.value.kind, amount);
  const moved = { ...source, value, version: source.version + 1 };
  return { ...trial, sources: new Map(trial.sources).set(id, moved) };
}

function tryPromise(
  { id, title }: BidPromise,
  wording: Wording,
  { sendsAt, sources }: Trial,
  { rules }: Bid,
): TriedPromise {
  const tried = { id, title: toPlainText(title, sources) };
  if (wording.sentence === '') {
    return { ...tried, kind: 'notWritten', reasons: [], otherWay: null };
  }
  const { kind, reasons } = promiseStatus({ wording, isApproved: true }, sources, sendsAt);
  const usedRules = rules.filter((rule) => sourcesOf(wording).includes(rule.id));
  const otherWay = usedRules.find((rule) => rule.otherWay !== null)?.otherWay?.text ?? null;

  return {
    ...tried,
    kind,
    reasons: kind === 'safe' ? [] : reasons,
    otherWay: kind === 'broken' ? otherWay : null,
  };
}

function toAmount(value: Value): number {
  switch (value.kind) {
    case 'money':
      return value.pence / 100;
    case 'number':
      return value.amount;
    case 'instant':
      return Date.parse(value.time);
    case 'text':
      return Number.NaN;
  }
}

function toValue(kind: Value['kind'], amount: number): Value {
  switch (kind) {
    case 'money':
      return money(amount);
    case 'instant':
      return instant(new Date(amount).toISOString());
    case 'number':
    case 'text':
      return number(amount);
  }
}
