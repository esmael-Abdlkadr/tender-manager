import { setTimeout as pause } from 'node:timers/promises';
import { Inject, Injectable } from '@nestjs/common';
import { Database } from '../db/database.js';
import { type AiTask, askModels, type AskResult, speedOf } from './ai-task.js';
import {
  findAnswer,
  insertAnswer,
  type SavedAnswer,
  type Spender,
  takeCall,
} from './ai.queries.js';
import { LANGUAGE_MODELS, type LanguageModels } from './language-model.js';

const busyPauseMs = 3_000;

export type AiFailure = Exclude<AskResult<never>, { kind: 'answered' }> | { kind: 'notConnected' };

export type AiResult<Answer> =
  ({ kind: 'answered'; isSaved: boolean } & SavedAnswer<Answer>) | AiFailure;

export type AskAi = <Input extends object, Answer>(
  task: AiTask<Input, Answer>,
  input: Input,
) => Promise<AiResult<Answer>>;

export function quickly(ask: AskAi): AskAi {
  return (task, input) => ask({ ...task, speed: 'quick' }, input);
}

@Injectable()
export class AiService {
  constructor(
    private readonly database: Database,
    @Inject(LANGUAGE_MODELS) private readonly models: LanguageModels,
  ) {}

  async ask<Input extends object, Answer>(
    spender: Spender,
    task: AiTask<Input, Answer>,
    input: Input,
  ): Promise<AiResult<Answer>> {
    const result = await this.askPrivately(spender, task, input);
    if (result.kind === 'answered' && !result.isSaved) {
      await this.database.asSystem((tx) => insertAnswer(tx, task, input, result));
    }
    return result;
  }

  async askPrivately<Input extends object, Answer>(
    spender: Spender,
    task: AiTask<Input, Answer>,
    input: Input,
  ): Promise<AiResult<Answer>> {
    const saved = await this.database.asSystem((tx) => findAnswer(tx, task, input));
    if (saved) {
      return { kind: 'answered', isSaved: true, ...saved };
    }
    const speed = speedOf(task);
    const models = this.models[speed];
    if (models.length === 0) {
      return { kind: 'notConnected' };
    }

    const askOnce = () =>
      askModels(models, task, input, () =>
        this.database.asSystem((tx) => takeCall(tx, spender, speed)),
      );
    let result = await askOnce();
    if (result.kind === 'busy' && speed === 'quick') {
      await pause(busyPauseMs);
      result = await askOnce();
    }
    return result.kind === 'answered'
      ? { ...result, isSaved: false, answeredAt: new Date() }
      : result;
  }
}
