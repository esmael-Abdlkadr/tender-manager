import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { demoFacts, demoGoal, demoTender } from '@tender/demo';
import { money } from '@tender/engine';
import { readPdf } from '@tender/pdf';
import { z } from 'zod';
import type { SavedBid } from '../bids/bids.queries.js';
import { createBlankBid, createDemoBid } from '../bids/demo-bid.js';
import { draftAnswers } from '../first-draft/draft-answers.js';
import { toChangeInput, toRuleVersions } from '../guard/changed-rules.js';
import { toFileInput } from '../file-rules/found-rules.js';
import { readChange } from '../guard/read-change.js';
import { readFirstTenders } from '../scout/first-tenders.js';
import type { NewTender } from '../scout/found-tender.js';
import { fitsGoal } from '../scout/judge-tender.js';
import { readRules, toRulesInput } from '../scout/read-rules.js';
import { readDemoNotices, readFirstRules } from '../tenders/demo-tender.js';
import { findOpenPromises } from '../writer/saved-answers.js';
import { type DraftResult, writeDraft } from '../writer/sentence-draft.js';
import type { AskAi } from './ai.service.js';
import { answerKey, askModels, checkAnswer, speedOf } from './ai-task.js';
import { Gemini, modelNames } from './gemini.js';
import type { LanguageModels } from './language-model.js';
import { readRecordedAnswers, writeRecordedAnswers } from './recorded-answers.js';

const { GEMINI_API_KEY } = z.object({ GEMINI_API_KEY: z.string().min(1) }).parse(process.env);
const exampleFile = join(import.meta.dirname, '../../../web/public/example-buyer-file.pdf');
const onlyModel = z.enum(modelNames.careful).optional().parse(process.argv[2]);
const models: LanguageModels = {
  careful: (onlyModel ? [onlyModel] : modelNames.careful).map(
    (name) => new Gemini(GEMINI_API_KEY, name),
  ),
  quick: modelNames.quick.map((name) => new Gemini(GEMINI_API_KEY, name, 'quick')),
};
const recorded = new Map((await readRecordedAnswers()).map((item) => [item.key, item]));
const usedKeys = new Set<string>();
const tender = {
  ...demoTender,
  checkedAt: null,
  latestNoticeId: null,
  latestNoticeAt: null,
};

const askAndRecord: AskAi = async (task, input) => {
  const key = answerKey(task, input);
  usedKeys.add(key);
  const old = recorded.get(key);
  const checked = old && checkAnswer(task, input, old.answer);
  if (old && checked?.kind === 'answered') {
    return { ...checked, isSaved: true, model: old.model, answeredAt: old.answeredAt };
  }

  const result = await askModels(models[speedOf(task)], task, input, () => Promise.resolve(true));
  if (result.kind !== 'answered') {
    return { kind: 'noAnswer' };
  }
  const answered = { answer: result.answer, model: result.model, answeredAt: new Date() };
  recorded.set(key, { key, task: task.name, taskVersion: task.version, ...answered });
  writeRecordedAnswers([...recorded.values()]);
  return { kind: 'answered', isSaved: false, ...answered };
};

const story = await readStory();
const results = await Promise.all([
  ...writeOpenPromises(story),
  ...writeOpenPromises(withLowInsurance(story)),
  ...(await writeFromFirstDraft(story)),
]);
const readings = await Promise.all([
  readExampleFile(story),
  ...(await listTendersToRead()).map(readTender),
]);
const missing =
  results.filter(({ kind }) => kind !== 'written').length +
  readings.filter(({ kind }) => kind !== 'answered').length;
if (missing > 0) {
  throw new Error(`${missing} answers are missing. Run this again to ask only for them.`);
}
writeRecordedAnswers([...usedKeys].flatMap((key) => recorded.get(key) ?? []));

async function readBlankBid(): Promise<SavedBid> {
  const notices = await readDemoNotices();
  const ruleVersions = readFirstRules(notices);
  return createBlankBid(
    { id: randomUUID(), round: 1 },
    { tender, notice: notices.first, previousNotice: null, ruleVersions },
    [...demoFacts],
  );
}

async function writeFromFirstDraft(saved: SavedBid): Promise<Promise<DraftResult>[]> {
  const blank = await readBlankBid();
  const result = await draftAnswers(askAndRecord, blank);
  if (result.kind !== 'written') {
    return [Promise.resolve(result)];
  }
  const promises = blank.promises.map((promise) => {
    const draft = result.drafts.find(({ promiseId }) => promiseId === promise.id);
    return { ...promise, approval: draft ? { ...draft, version: 1 } : null };
  });
  return writeOpenPromises({ ...saved, promises });
}

async function readStory(): Promise<SavedBid> {
  const { first, change } = await readDemoNotices();
  const firstRules = readFirstRules({ first, change });

  const reading = await askAndRecord(readChange, toChangeInput(firstRules, first, change));
  if (reading.kind !== 'answered') {
    throw new Error('Nobody read the change. Run this again.');
  }
  const ruleVersions = [...firstRules, ...toRuleVersions(reading.answer, firstRules, change)];
  return createDemoBid(
    { id: randomUUID(), round: 1 },
    { tender, notice: first, previousNotice: null, ruleVersions: firstRules },
    { tender, notice: change, previousNotice: first, ruleVersions },
  );
}

async function readExampleFile({ ruleVersions }: SavedBid) {
  const file = await readPdf(await readFile(exampleFile));
  if (!file) {
    throw new Error('Nobody can open the example file');
  }
  return askAndRecord(readChange, toFileInput(ruleVersions, file.pages));
}

async function listTendersToRead(): Promise<NewTender[]> {
  const news = await readFirstTenders();
  const cancelledIds = new Set(
    news.flatMap((item) => (item.kind === 'cancelled' ? [item.tenderId] : [])),
  );
  return news
    .flatMap((item) => (item.kind === 'found' ? [item.tender] : []))
    .filter(
      (tender) =>
        !cancelledIds.has(tender.id) && tender.sections.length > 0 && fitsGoal(tender, demoGoal),
    );
}

function readTender({ sections }: NewTender) {
  return askAndRecord(readRules, toRulesInput(demoFacts, sections));
}

function writeOpenPromises(saved: SavedBid) {
  return findOpenPromises(saved).map((promise) => writeDraft(askAndRecord, saved, promise));
}

function withLowInsurance(saved: SavedBid): SavedBid {
  const facts = saved.facts.map((fact) =>
    fact.id === 'cyber-insurance' ? { ...fact, version: 2, value: money(500_000) } : fact,
  );
  return { ...saved, facts, promises: saved.promises.filter(({ key }) => key === 'insurance') };
}
