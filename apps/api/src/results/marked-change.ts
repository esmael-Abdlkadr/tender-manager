import type { Section } from '@tender/engine';

export type Mark = 'yes' | 'no' | 'unsure';

export type MarkedItem = {
  sectionId: string;
  title: string;
  before: string;
  after: string;
  isImportant: Mark;
};

export type MarkedChange = {
  tenderId: string;
  title: string;
  buyer: string;
  before: readonly Section[];
  after: readonly Section[];
  items: readonly MarkedItem[];
};

export type Finding = { title: string; quotes: readonly string[] };
