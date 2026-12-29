import { createHash } from 'node:crypto';
import { z } from 'zod';
import { modelNames } from './gemini.js';
import type { LanguageModel, Question, Speed } from './language-model.js';

export type AiTask<Input extends object, Answer> = {
  name: string;
  version: number;
  speed?: Speed;
  instructions: string;
  answerSchema: (input: Input) => z.ZodType<Answer>;
  findProblems: (answer: Answer, input: Input) => string[];
};

export type AskResult<Answer> =
  | { kind: 'answered'; answer: Answer; model: string }
  | { kind: 'busy' }
  | { kind: 'limitReached' }
  | { kind: 'noAnswer' };

export function speedOf({ speed = 'careful' }: { speed?: Speed }): Speed {
  return speed;
}

export async function askModels<Input extends object, Answer>(
  models: readonly LanguageModel[],
  task: AiTask<Input, Answer>,
  input: Input,
  takeCall: () => Promise<boolean>,
): Promise<AskResult<Answer>> {
  let problems: string[] = [];
  let isBusy = false;

  for (const model of models) {
    if (!(await takeCall())) {
      return { kind: 'limitReached' };
    }
    const reply = await model.ask(toQuestion(task, input, problems));
    isBusy = reply.kind === 'busy';
    if (reply.kind === 'answered') {
      const checked = checkAnswer(task, input, parseJson(reply.text));
      if (checked.kind === 'answered') {
        return { ...checked, model: model.name };
      }
      problems = checked.problems;
    }
  }
  return { kind: isBusy ? 'busy' : 'noAnswer' };
}

export function checkAnswer<Input extends object, Answer>(
  task: AiTask<Input, Answer>,
  input: Input,
  data: unknown,
): { kind: 'answered'; answer: Answer } | { kind: 'wrong'; problems: string[] } {
  const parsed = task.answerSchema(input).safeParse(data);
  if (!parsed.success) {
    return { kind: 'wrong', problems: [z.prettifyError(parsed.error)] };
  }
  const problems = task.findProblems(parsed.data, input);
  return problems.length === 0
    ? { kind: 'answered', answer: parsed.data }
    : { kind: 'wrong', problems };
}

export function answerKey<Input extends object, Answer>(
  task: AiTask<Input, Answer>,
  input: Input,
): string {
  const question = toQuestion(task, input, []);
  return createHash('sha256')
    .update(JSON.stringify([modelNames[speedOf(task)], task.name, task.version, question]))
    .digest('hex');
}

function toQuestion<Input extends object, Answer>(
  { answerSchema, instructions }: AiTask<Input, Answer>,
  input: Input,
  problems: readonly string[],
): Question {
  return {
    instructions,
    input: JSON.stringify(problems.length === 0 ? input : { ...input, problems }, null, 2),
    answerSchema: z.toJSONSchema(answerSchema(input)),
  };
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}
