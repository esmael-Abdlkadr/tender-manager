export type Section = {
  id: string;
  title: string;
  text: string;
};

export type SectionChange = {
  id: string;
  title: string;
  before: string | null;
  after: string | null;
};

export function compareSections(
  before: readonly Section[],
  after: readonly Section[],
): SectionChange[] {
  const previous = new Map(before.map((section) => [section.id, section]));
  const current = new Set(after.map(({ id }) => id));

  const removed = before
    .filter(({ id }) => !current.has(id))
    .map(({ id, title, text }) => ({ id, title, before: text, after: null }));
  const addedOrChanged = after
    .map(({ id, title, text }) => ({
      id,
      title,
      before: previous.get(id)?.text ?? null,
      after: text,
    }))
    .filter((change) => change.before === null || !isSameText(change.before, change.after));

  return [...addedOrChanged, ...removed];
}

export function isSameText(left: string, right: string): boolean {
  return withoutExtraSpaces(left) === withoutExtraSpaces(right);
}

export function withoutExtraSpaces(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}
