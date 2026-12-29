export type SourceId = string;

export type Value =
  | { kind: 'money'; pence: number }
  | { kind: 'instant'; time: string }
  | { kind: 'number'; amount: number }
  | { kind: 'text'; text: string };

export type Source = {
  id: SourceId;
  version: number;
  value: Value;
  isPrivate?: boolean;
};

export type Sources = ReadonlyMap<SourceId, Source>;

export function money(pounds: number): Value {
  return { kind: 'money', pence: Math.round(pounds * 100) };
}

export function instant(time: string): Value {
  return { kind: 'instant', time };
}

export function number(amount: number): Value {
  return { kind: 'number', amount };
}

export function text(words: string): Value {
  return { kind: 'text', text: words };
}
