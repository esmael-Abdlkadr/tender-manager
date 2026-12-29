export type Question = {
  instructions: string;
  input: string;
  answerSchema: unknown;
};

export type Reply = { kind: 'answered'; text: string } | { kind: 'busy' } | { kind: 'unavailable' };

export type LanguageModel = {
  readonly name: string;
  ask(question: Question): Promise<Reply>;
};

export type Speed = 'careful' | 'quick';

export type LanguageModels = Readonly<Record<Speed, readonly LanguageModel[]>>;

export const LANGUAGE_MODELS = Symbol('LANGUAGE_MODELS');
