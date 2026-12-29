export type SourceId = string;

export type Value =
  | { kind: 'money'; pence: number }
  | { kind: 'instant'; time: string }
  | { kind: 'number'; amount: number };

export type Source = {
  id: SourceId;
  version: number;
  value: Value | null;
};

export type Sources = ReadonlyMap<SourceId, Source>;

export function money(pounds: number): Value {
  return { kind: 'money', pence: pounds * 100 };
}

export function instant(time: string): Value {
  return { kind: 'instant', time };
}

export function number(amount: number): Value {
  return { kind: 'number', amount };
}
