import { Logger } from '@nestjs/common';
import { z } from 'zod';
import type { LanguageModel, Question, Reply, Speed } from './language-model.js';

export const modelNames = {
  careful: ['gemini-helium', 'gemini-4-hydrogen'],
  quick: ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'],
} as const;

const endpoint = 'https://generativelanguage.googleapis.com/v1beta/interactions';
const timeLimitsMs: Record<Speed, number> = { careful: 60_000, quick: 20_000 };
const busyStatuses = new Set([429, 503]);

const interactionSchema = z.object({
  status: z.literal('completed'),
  steps: z.array(
    z.object({
      type: z.string(),
      content: z.array(z.object({ text: z.string().default('') })).default([]),
    }),
  ),
});

export class Gemini implements LanguageModel {
  private readonly logger = new Logger(Gemini.name);

  constructor(
    private readonly apiKey: string,
    readonly name: string,
    private readonly speed: Speed = 'careful',
  ) {}

  async ask(question: Question): Promise<Reply> {
    try {
      const response = await this.send(question);
      if (response.ok) {
        return { kind: 'answered', text: readText(await response.json()) };
      }
      this.logger.warn(`${this.name} answered with status ${response.status}`);
      return { kind: busyStatuses.has(response.status) ? 'busy' : 'unavailable' };
    } catch (error) {
      const reason = error instanceof Error ? error.name : 'unknown error';
      this.logger.warn(`${this.name} did not answer: ${reason}`);
      return { kind: reason === 'TimeoutError' ? 'busy' : 'unavailable' };
    }
  }

  private send({ instructions, input, answerSchema }: Question): Promise<Response> {
    return fetch(endpoint, {
      method: 'POST',
      signal: AbortSignal.timeout(timeLimitsMs[this.speed]),
      headers: { 'content-type': 'application/json', 'x-goog-api-key': this.apiKey },
      body: JSON.stringify({
        model: this.name,
        store: false,
        system_instruction: instructions,
        input,
        generation_config: { thinking_level: 'low' },
        response_format: { type: 'text', mime_type: 'application/json', schema: answerSchema },
      }),
    });
  }
}

function readText(body: unknown): string {
  return interactionSchema
    .parse(body)
    .steps.filter(({ type }) => type === 'model_output')
    .flatMap(({ content }) => content.map(({ text }) => text))
    .join('');
}
