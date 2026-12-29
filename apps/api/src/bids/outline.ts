import type { Wording } from '@tender/engine';

export type Outline = Omit<Wording, 'sentence'> & { question: string };
