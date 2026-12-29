import type { FoundTenderRow } from '../scout/found-tender.js';
import { type Desk, nameTender } from './desk.js';
import type { Look } from './next-move.js';

type Search = Pick<
  Extract<Look, { tool: 'searchTenders' }>,
  'maximumPounds' | 'startsAfter' | 'words'
>;

export type NamedTender = { name: string; found: FoundTenderRow };

const mostTenders = 8;
const titlePoints = 3;

export function searchTenders({ tenders }: Pick<Desk, 'tenders'>, search: Search): NamedTender[] {
  const words = search.words.map((word) => word.trim().toLowerCase()).filter(Boolean);
  return tenders
    .map((found, index) => ({ name: nameTender(index), found, points: countPoints(found, words) }))
    .filter(({ found, points }) => fits(found, search) && (words.length === 0 || points > 0))
    .toSorted((left, right) => right.points - left.points)
    .slice(0, mostTenders)
    .map(({ found, name }) => ({ name, found }));
}

function countPoints(
  { description, title }: Pick<FoundTenderRow, 'title' | 'description'>,
  words: readonly string[],
): number {
  const inTitle = title.toLowerCase();
  const inDescription = description.toLowerCase();
  return words.reduce(
    (points, word) =>
      points + (inTitle.includes(word) ? titlePoints : 0) + (inDescription.includes(word) ? 1 : 0),
    0,
  );
}

function fits(
  { startsAt, value }: Pick<FoundTenderRow, 'startsAt' | 'value'>,
  { maximumPounds, startsAfter }: Search,
): boolean {
  const isCheapEnough =
    maximumPounds === null || (value?.kind === 'money' && value.pence <= maximumPounds * 100);
  const isLateEnough =
    startsAfter === null || (startsAt !== null && startsAt.getTime() >= Date.parse(startsAfter));
  return isCheapEnough && isLateEnough;
}
