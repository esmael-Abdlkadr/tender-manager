import type { LanguageModel, Question, Reply } from '../ai/language-model.js';

type FakeReply = Reply | Promise<Reply> | ((question: Question) => Reply);

export class FakeModel implements LanguageModel {
  readonly questions: Question[] = [];
  private replies: FakeReply[] = [];

  constructor(readonly name = 'fake-model') {}

  willReply(...replies: FakeReply[]): void {
    this.questions.length = 0;
    this.replies = replies;
  }

  ask(question: Question): Promise<Reply> {
    this.questions.push(question);
    const reply = this.replies.shift() ?? { kind: 'unavailable' };
    return Promise.resolve(typeof reply === 'function' ? reply(question) : reply);
  }
}

export function answered(answer: unknown): Reply {
  return { kind: 'answered', text: JSON.stringify(answer) };
}
