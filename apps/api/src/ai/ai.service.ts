import { Inject, Injectable } from '@nestjs/common';
import { Database } from '../db/database.js';
import type { VisitorId } from '../visitors/visitor-id.js';
import { type AiTask, askModels, type AskResult } from './ai-task.js';
import { findAnswer, insertAnswer, type SavedAnswer, takeCall } from './ai.queries.js';
import { LANGUAGE_MODELS, type LanguageModel } from './language-model.js';

export type AiFailure = Exclude<AskResult<never>, { kind: 'answered' }> | { kind: 'notConnected' };

export type AiResult<Answer> =
  ({ kind: 'answered'; isSaved: boolean } & SavedAnswer<Answer>) | AiFailure;

export type AskAi = <Input extends object, Answer>(
  task: AiTask<Input, Answer>,
  input: Input,
) => Promise<AiResult<Answer>>;

@Injectable()
export class AiService {
  constructor(
    private readonly database: Database,
    @Inject(LANGUAGE_MODELS) private readonly models: readonly LanguageModel[],
  ) {}

  async ask<Input extends object, Answer>(
    visitorId: VisitorId,
    task: AiTask<Input, Answer>,
    input: Input,
  ): Promise<AiResult<Answer>> {
    const saved = await this.database.asSystem((tx) => findAnswer(tx, task, input));
    if (saved) {
      return { kind: 'answered', isSaved: true, ...saved };
    }
    if (this.models.length === 0) {
      return { kind: 'notConnected' };
    }

    const result = await askModels(this.models, task, input, () =>
      this.database.asSystem((tx) => takeCall(tx, visitorId)),
    );
    if (result.kind !== 'answered') {
      return result;
    }
    const answered = { answer: result.answer, model: result.model, answeredAt: new Date() };
    await this.database.asSystem((tx) => insertAnswer(tx, task, input, answered));
    return { kind: 'answered', isSaved: false, ...answered };
  }
}
