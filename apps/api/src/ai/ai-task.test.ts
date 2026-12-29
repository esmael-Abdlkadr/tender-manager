import { beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { answered, FakeModel } from '../testing/fake-model.js';
import { type AiTask, askModels } from './ai-task.js';

const countWords: AiTask<{ text: string }, { words: number }> = {
  name: 'count-words',
  version: 1,
  instructions: 'Count the words.',
  answerSchema: () => z.object({ words: z.number() }),
  findProblems: ({ words }, { text }) =>
    words === text.split(' ').length ? [] : [`${words} is wrong.`],
};
const input = { text: 'three small words' };
const right = answered({ words: 3 });
const wrong = answered({ words: 4 });

describe('askModels', () => {
  const first = new FakeModel('first');
  const second = new FakeModel('second');
  const takeCall = vi.fn<() => Promise<boolean>>();
  const ask = () => askModels([first, second], countWords, input, takeCall);

  beforeEach(() => {
    first.willReply();
    second.willReply();
    takeCall.mockReset().mockResolvedValue(true);
  });

  it('takes the answer of the first model', async () => {
    first.willReply(right);

    expect(await ask()).toEqual({ kind: 'answered', answer: { words: 3 }, model: 'first' });
    expect(second.questions).toEqual([]);
    expect(takeCall).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['is busy', { kind: 'busy' } as const],
    ['does not answer', { kind: 'unavailable' } as const],
    ['sends text that is not JSON', { kind: 'answered', text: 'Three!' } as const],
    ['sends another form', answered({ count: 3 })],
  ])('asks the second model when the first one %s', async (_, reply) => {
    first.willReply(reply);
    second.willReply(right);

    expect(await ask()).toMatchObject({ kind: 'answered', model: 'second' });
    expect(takeCall).toHaveBeenCalledTimes(2);
  });

  it('tells the second model what was wrong', async () => {
    first.willReply(wrong);
    second.willReply(right);

    await ask();

    expect(first.questions[0]?.input).not.toContain('problems');
    expect(JSON.parse(second.questions[0]?.input ?? '')).toEqual({
      ...input,
      problems: ['4 is wrong.'],
    });
  });

  it('never gives a wrong answer', async () => {
    first.willReply(wrong);
    second.willReply(wrong);

    expect(await ask()).toEqual({ kind: 'noAnswer' });
  });

  it('says that everyone is busy', async () => {
    first.willReply({ kind: 'busy' });
    second.willReply({ kind: 'busy' });

    expect(await ask()).toEqual({ kind: 'busy' });
  });

  it('asks nobody when no call is left', async () => {
    takeCall.mockResolvedValue(false);

    expect(await ask()).toEqual({ kind: 'limitReached' });
    expect(first.questions).toEqual([]);
  });
});
