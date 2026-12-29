import type { LanguageModel, Question, Reply } from '../ai/language-model.js';

export class FakeModel implements LanguageModel {
  readonly questions: Question[] = [];
  private replies: (Reply | Promise<Reply>)[] = [];

  constructor(readonly name = 'fake-model') {}

  willReply(...replies: (Reply | Promise<Reply>)[]): void {
    this.questions.length = 0;
    this.replies = replies;
  }

  ask(question: Question): Promise<Reply> {
    this.questions.push(question);
    return Promise.resolve(this.replies.shift() ?? { kind: 'unavailable' });
  }
}

export function answered(answer: unknown): Reply {
  return { kind: 'answered', text: JSON.stringify(answer) };
}
