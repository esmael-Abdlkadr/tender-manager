import { z } from 'zod';
import { Gemini } from '../ai/gemini.js';
import type { LanguageModel } from '../ai/language-model.js';
import { askWay, ways } from './compare-ways.js';
import { readMarkedChanges, readTestAnswers, writeTestAnswers } from './test-files.js';

const { GEMINI_API_KEY } = z.object({ GEMINI_API_KEY: z.string().min(1) }).parse(process.env);
const group = z.enum(['practice', 'final']).parse(process.argv[2]);
const gemini = new Gemini(GEMINI_API_KEY, 'gemini-4-hydrogen');

const model: LanguageModel = {
  name: gemini.name,
  async ask(question) {
    const reply = await gemini.ask(question);
    if (reply.kind !== 'answered') {
      throw new Error('Gemini did not answer. Run this again to ask only for the missing answers.');
    }
    return reply;
  },
};

const changes = (await readMarkedChanges()).filter((change) => change.group === group);
const answers = await readTestAnswers();

for (const change of changes) {
  for (const way of ways) {
    const { tenderId } = change;
    if (!answers.some((answer) => answer.tenderId === tenderId && answer.way === way)) {
      const findings = await askWay(way, [model, model], change);
      answers.push({
        tenderId,
        way,
        model: model.name,
        answeredAt: new Date().toISOString(),
        findings,
      });
      await writeTestAnswers(answers);
    }
  }
}
